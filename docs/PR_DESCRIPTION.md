Session card, a new crew of characters, and a sleeping bubble that bursts

## What changes

- **Session card replaces the project picture carousel.** It shows the model, run time, context used, estimated cost, tool calls, agents started and the most used tools. The folder scan for pictures goes away with the carousel.
- **New mascot.** An original pixel swordsman, Bram, with a wide-brimmed hat and white beard, replaces the figure above the prompt and leads the crew in the panel.
- **A crew for the agents.** Each kind of agent has its own skin, hair, coat and headgear in the panel.
- **Sleeping.** Two swords lie on the floor and a bubble swells at the sleeper's nose. It bursts when work arrives.

## Screenshots

Rendered from the plugin's drawing code with made-up data. These are not screen captures.

![Mascot asleep, waking and working](docs/screenshots/mascot.png)

![The agent crew](docs/screenshots/crew.png)

![The session card](docs/screenshots/session-card.png)

## Testing

- `claude plugin test` on Claude Code 2.1.358: all tests pass.
- Tests for the picture carousel are removed, and one is added for the session card.
- Not yet checked by eye in a running app.

## Notes for review

- This removes a feature some users may rely on.
- Tool and agent counts cover only the time the plugin is loaded.
- README and CHANGELOG still describe the pictures and need updating if this is accepted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
