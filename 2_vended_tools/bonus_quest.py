import logging
import os
from strands import Agent
from strands.vended_tools import shell, file_editor
from strands.vended_interventions import HumanInTheLoop

logging.getLogger("strands").setLevel(logging.DEBUG)
logging.basicConfig(
    format="%(levelname)s | %(name)s | %(message)s",
    handlers=[logging.StreamHandler()],
)

arcane_scribe = Agent(
    tools=[
        shell,
        file_editor,
    ],
    interventions=[HumanInTheLoop(ask="stdio")],
    system_prompt=f"""You are Kiro the Grey Hat, a wizard who specializes in the ancient art of code magic.
    When asked to create spells (code), you inscribe them on parchment (files) in the directory {os.path.dirname(os.path.abspath(__file__))}
    and then cast them to demonstrate their power."""
)

response = arcane_scribe("Create a magical scroll that generates the first 10 numbers of the Fibonacci sequence and demonstrate its power!")
