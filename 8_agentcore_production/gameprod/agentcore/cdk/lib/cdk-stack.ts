import { AgentCoreApplication, type AgentCoreApplicationProps } from '@aws/agentcore-cdk';
import { Aws, CfnOutput, CfnResource, Fn, Stack, type StackProps } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface AgentCoreStackProps extends StackProps {
  /** Props for the AgentCore application, produced by transformAgentCoreJson from agentcore/agentcore.json. */
  application: AgentCoreApplicationProps;
}

/**
 * The stack the AgentCore CLI deploys. Everything declared in agentcore/agentcore.json is
 * created by the AgentCoreApplication construct. Add your own resources below it and wire
 * them to your runtimes and harnesses through the application's accessors.
 */
export class AgentCoreStack extends Stack {
  public readonly application: AgentCoreApplication;

  constructor(scope: Construct, id: string, props: AgentCoreStackProps) {
    super(scope, id, props);
    this.application = new AgentCoreApplication(this, 'Application', props.application);
    const app = this.application;

    // Everything below depends on the runtimes agentcore.json declares, so that
    // `agentcore remove all` + `agentcore deploy --yes` really empties the stack: the knowledge
    // base exists only for the Rules Agent, and `runtime(name)` throws for an undeclared runtime.
    const rulesKbId = app.runtimes.has('rulesagent') ? this.addRulesKnowledgeBase() : undefined;
    if (rulesKbId !== undefined) {
      app.runtime('rulesagent').addEnvironmentVariable('KNOWLEDGE_BASE_RULES_ID', rulesKbId);
    }

    // Wiring that the workshop pages do by hand between deploys (8.3 Step 2, 8.4 Step 3), done here
    // so a single `agentcore deploy` creates and connects all four bricks: the Game Master gets the
    // URLs of the other three runtimes, which only exist at deploy time. `invocationUrl` ends in
    // `?qualifier=DEFAULT`; drop it, since the A2A client appends `/.well-known/agent-card.json` to
    // the URL. The IAM rights stay in the bricks' additionalPolicies (kb-policy.json,
    // invoke-policy.json), as on the pages.
    const baseUrl = (runtime: string) => Fn.select(0, Fn.split('?', app.runtime(runtime).invocationUrl));
    const gameMasterEnv: Record<string, string> = {
      diceserver: 'DICE_SERVER_URL',
      characteragent: 'CHARACTER_AGENT_URL',
      rulesagent: 'RULES_AGENT_URL',
    };
    if (app.runtimes.has('gamemaster')) {
      for (const [runtime, envName] of Object.entries(gameMasterEnv)) {
        if (app.runtimes.has(runtime)) {
          app.runtime('gamemaster').addEnvironmentVariable(envName, baseUrl(runtime));
        }
      }
    }
    for (const runtime of app.runtimes.keys()) {
      new CfnOutput(this, `${runtime}Url`, { value: baseUrl(runtime) });
    }

    // Example: give a runtime a DynamoDB table.
    //
    // import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
    // const orders = new dynamodb.Table(this, 'Orders', {
    //   partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
    // });
    // const checkout = this.application.runtime('checkout'); // or .harness('support')
    // checkout.grantReadWrite(orders);
    // checkout.addEnvironmentVariable('ORDERS_TABLE', orders.tableName);
  }

  /**
   * The Rules Agent's knowledge base (workshop chapter 8, Step 3 / 8.3); returns its id.
   *
   * CLI 0.31.1 created it with `agentcore add knowledge-base`; 1.6.0 can only attach an existing
   * knowledge base. This mirrors what 0.31.1's construct deployed (@aws/agentcore-cdk
   * 0.1.0-alpha.54, AgentCoreKnowledgeBase): a Bedrock *managed* knowledge base, where Bedrock
   * stores the vectors itself, read through the managed S3 connector. A self-managed vector
   * store (S3 Vectors) is denied to the workshop's CloudFormation role, the managed kind is not.
   * The names follow 0.31.1's `<project>_<kb>` scheme. The PDF bucket is created by hand.
   */
  private addRulesKnowledgeBase(): string {
    const kbName = 'gameprod_rules';
    const rulesBucket = `gameprod-rules-${Aws.ACCOUNT_ID}`;
    const rulesBucketArn = `arn:${Aws.PARTITION}:s3:::${rulesBucket}`;
    const embeddingModelArn = `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}::foundation-model/amazon.titan-embed-text-v2:0`;

    const kbRole = new iam.Role(this, 'RulesKnowledgeBaseRole', {
      assumedBy: new iam.ServicePrincipal('bedrock.amazonaws.com', {
        conditions: {
          StringEquals: { 'aws:SourceAccount': Aws.ACCOUNT_ID },
          ArnLike: {
            'aws:SourceArn': `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}:${Aws.ACCOUNT_ID}:knowledge-base/*`,
          },
        },
      }),
      description: `AgentCore Knowledge Base service role for ${kbName}`,
    });
    // Creating the knowledge base already calls the embedding model to check it is reachable.
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [
        embeddingModelArn,
        `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}:${Aws.ACCOUNT_ID}:inference-profile/*`,
      ],
    }));
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:GetObject', 's3:ListBucket'],
      resources: [rulesBucketArn, `${rulesBucketArn}/*`],
      conditions: { StringEquals: { 'aws:ResourceAccount': Aws.ACCOUNT_ID } },
    }));

    // Raw CloudFormation, as 0.31.1 did: the MANAGED type is newer than the typed L1 props.
    const rulesKb = new CfnResource(this, 'RulesKnowledgeBase', {
      type: 'AWS::Bedrock::KnowledgeBase',
      properties: {
        Name: kbName,
        Description: 'Basic Rules',
        RoleArn: kbRole.roleArn,
        KnowledgeBaseConfiguration: {
          Type: 'MANAGED',
          ManagedKnowledgeBaseConfiguration: { EmbeddingModelArn: embeddingModelArn },
        },
      },
    });
    // The role and its policy must exist before the knowledge base checks the model.
    rulesKb.node.addDependency(kbRole);

    const rulesSource = new CfnResource(this, 'RulesDataSource', {
      type: 'AWS::Bedrock::DataSource',
      properties: {
        Name: `${kbName}_ds_pdf`,
        KnowledgeBaseId: rulesKb.ref,
        DataDeletionPolicy: 'RETAIN',
        DataSourceConfiguration: {
          Type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR',
          ManagedKnowledgeBaseConnectorConfiguration: {
            ConnectorParameters: {
              type: 'S3',
              version: '1', // a string: the connector rejects the number 1
              connectionConfiguration: {
                bucketArn: rulesBucketArn,
                bucketName: rulesBucket,
                bucketOwnerAccountId: Aws.ACCOUNT_ID,
              },
            },
          },
        },
      },
    });

    // 0.31.1's CLI started the ingestion after deploy; 1.x does not know about this knowledge
    // base, so start it by hand (aws bedrock-agent start-ingestion-job) with these two ids.
    new CfnOutput(this, 'RulesKnowledgeBaseId', { value: rulesKb.ref });
    new CfnOutput(this, 'RulesDataSourceId', { value: rulesSource.getAtt('DataSourceId').toString() });
    return rulesKb.ref;
  }
}
