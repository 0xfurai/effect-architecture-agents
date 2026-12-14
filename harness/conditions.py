"""Experimental conditions: which implementation the agent gets, and which documentation."""

EFFECT_DOCS = ["AGENTS.md", "CLAUDE.md", "ai-docs"]

ANNOUNCE_EFFECT_DOCS = """
## Library documentation

The Effect package ships documentation for this exact version. Read
`node_modules/effect/AGENTS.md` before you write Effect code. It links to examples in
`node_modules/effect/ai-docs`.
"""

# arm: fixture folder. docs: "shipped" (as installed), "stripped" (agent docs removed from
# the package), "announced" (as installed, and the project note points to them).
CONDITIONS = {
    "classical": {"arm": "classical", "docs": "none"},
    "typed": {"arm": "typed", "docs": "none"},
    "effect": {"arm": "effect", "docs": "shipped"},
    "effect_nodocs": {"arm": "effect", "docs": "stripped"},
    "effect_docs": {"arm": "effect", "docs": "announced"},
}

# The same implementations without the prose service rules: the code is the only carrier
# of the conventions.
for _name in ("classical", "typed", "effect"):
    CONDITIONS[f"{_name}_norules"] = {**CONDITIONS[_name], "rules": False}

PILOT = ["classical", "typed", "effect"]
RULES_SENTENCE = "Follow the service rules of this project. "


def without_rules(note: str) -> str:
    start, end = note.index("## Service rules"), note.index("## Architecture")
    return note[:start] + note[end:]


def project_note(base: str, condition: dict) -> str:
    note = base if condition.get("rules", True) else without_rules(base)
    return note + (ANNOUNCE_EFFECT_DOCS if condition["docs"] == "announced" else "")


def task_prompt(prompt: str, condition: dict) -> str:
    return prompt if condition.get("rules", True) else prompt.replace(RULES_SENTENCE, "")
