import { AgentCoreApplication, type AgentCoreApplicationProps } from '@aws/agentcore-cdk';
import { Aws, CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import * as bedrock from 'aws-cdk-lib/aws-bedrock';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3vectors from 'aws-cdk-lib/aws-s3vectors';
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

    // The Rules Agent's knowledge base (workshop chapter 8, Step 3 / 8.3). CLI 0.31.1 had
    // `agentcore add knowledge-base`; 1.6.0 can only attach an existing one, so it is declared
    // here instead. The PDF bucket (gameprod-rules-<account>) is created by hand in Step 3.
    const rulesBucketArn = `arn:${Aws.PARTITION}:s3:::gameprod-rules-${Aws.ACCOUNT_ID}`;
    const embeddingModelArn = `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}::foundation-model/amazon.titan-embed-text-v2:0`;

    // Vector store: S3 Vectors, the cheapest store a Bedrock knowledge base can use (no cluster).
    // Bedrock keeps the chunk text and its own metadata in these two keys, which are too large
    // to be filterable, so the index must declare them non-filterable.
    const vectorBucket = new s3vectors.CfnVectorBucket(this, 'RulesVectorBucket', {
      vectorBucketName: `gameprod-rules-vectors-${Aws.ACCOUNT_ID}`,
    });
    const vectorIndex = new s3vectors.CfnIndex(this, 'RulesVectorIndex', {
      vectorBucketArn: vectorBucket.attrVectorBucketArn,
      indexName: 'rules',
      dataType: 'float32',
      dimension: 1024, // Titan Text Embeddings v2 default
      distanceMetric: 'cosine',
      metadataConfiguration: {
        nonFilterableMetadataKeys: ['AMAZON_BEDROCK_TEXT', 'AMAZON_BEDROCK_METADATA'],
      },
    });

    // The role Bedrock assumes to read the PDF, embed it and write the vectors. CDK applies the
    // workshop permissions boundary from cdk.context.json to it, like to every role in the stack.
    const kbRole = new iam.Role(this, 'RulesKnowledgeBaseRole', {
      assumedBy: new iam.ServicePrincipal('bedrock.amazonaws.com', {
        conditions: { StringEquals: { 'aws:SourceAccount': Aws.ACCOUNT_ID } },
      }),
    });
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [embeddingModelArn],
    }));
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:ListBucket'],
      resources: [rulesBucketArn],
    }));
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [`${rulesBucketArn}/*`],
    }));
    kbRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3vectors:GetIndex', 's3vectors:PutVectors', 's3vectors:GetVectors',
        's3vectors:DeleteVectors', 's3vectors:QueryVectors'],
      resources: [vectorIndex.attrIndexArn],
    }));

    const rulesKb = new bedrock.CfnKnowledgeBase(this, 'RulesKnowledgeBase', {
      name: 'gameprod-rules',
      description: 'Basic Rules',
      roleArn: kbRole.roleArn,
      knowledgeBaseConfiguration: {
        type: 'VECTOR',
        vectorKnowledgeBaseConfiguration: {
          embeddingModelArn,
          embeddingModelConfiguration: {
            bedrockEmbeddingModelConfiguration: { dimensions: 1024 },
          },
        },
      },
      storageConfiguration: {
        type: 'S3_VECTORS',
        s3VectorsConfiguration: { indexArn: vectorIndex.attrIndexArn },
      },
    });
    // Bedrock checks the role's permissions when the knowledge base is created.
    rulesKb.node.addDependency(kbRole);

    const rulesSource = new bedrock.CfnDataSource(this, 'RulesDataSource', {
      knowledgeBaseId: rulesKb.attrKnowledgeBaseId,
      name: 'basic-rules-pdf',
      dataSourceConfiguration: {
        type: 'S3',
        s3Configuration: { bucketArn: rulesBucketArn },
      },
    });

    // Creating the data source does not index anything: start an ingestion job after deploy
    // (aws bedrock-agent start-ingestion-job) with these two ids.
    new CfnOutput(this, 'RulesKnowledgeBaseId', { value: rulesKb.attrKnowledgeBaseId });
    new CfnOutput(this, 'RulesDataSourceId', { value: rulesSource.attrDataSourceId });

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
}
