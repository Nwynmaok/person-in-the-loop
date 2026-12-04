# A read-only connector

## The problem

Gym staff want quick answers about their members: how many are on each plan, which classes fill
up, which days are busy. An AI assistant connected to the member records can answer that, but
it could just as easily repeat one member's name, phone number or card details to whoever asks.

## The guardrail

The assistant only ever sees counts. Every tool result passes through one function,
[`gate()` in src/gate.ts](src/gate.ts), which:

- builds each result fresh from two fields only, a group label and a member count, so no
  personal field can ride along;
- accepts only labels from fixed lists in the code, never from the data;
- hides any group with fewer than `MIN_GROUP_SIZE` (5) members, zero included, as
  `{ "label": "Youth", "members": null, "hidden": true }`;
- returns no totals, so a hidden group can't be worked out by subtraction within one answer.

The tools only read: their inputs are fixed choices (no free text, no IDs), the data is frozen
when the server starts, and every tool is marked read-only.

**A limit of this example:** hiding works per answer. Several answers compared side by side can
still give a hidden group away. For example, the belay certification counts add up to all 60
members, and the plans that are shown add up to 56, so the hidden youth plan must have 4. This
example doesn't solve that.

## The example

An MCP server over **Ridgeline Bouldering**, an invented climbing gym with 60 invented members.
Every name, email (`@example.com`), phone number (555-01xx) and card number in
[data/members.json](data/members.json) is made up. The data is rebuilt the same way every time
by [scripts/generate-data.ts](scripts/generate-data.ts).

| Tool | Input | Answers |
|---|---|---|
| `members_by_plan` | none | Members on each plan |
| `class_signups` | none | Members signed up for each class |
| `visits_by_weekday` | optional plan | Members who visit on each weekday |
| `belay_certifications` | none | Members at each belay certification level |

This is what `members_by_plan` returns. The youth plan has four members, so it comes back
hidden:

```json
{
  "groups": [
    { "label": "Monthly", "members": 24 },
    { "label": "Annual", "members": 18 },
    { "label": "Punch card", "members": 9 },
    { "label": "Off-peak", "members": 5 },
    { "label": "Youth", "members": null, "hidden": true }
  ],
  "note": "Groups smaller than 5 members are hidden."
}
```

Run the tests (Node 22.12 or later):

```
npm install
npm test
```

The tests talk to the server through a real MCP client, the way Claude would, and prove that:

- **no personal value ever comes out.** Every name, first name, surname, email, phone number,
  birth date, emergency contact and card number in the data is searched for in every tool
  listing, every answer and every error message.
- **small groups are hidden.** The data is built so that groups of exactly 4 and exactly 5
  members always exist; the tests check both exist, then that 4 is hidden and 5 is shown.
- **every tool goes through the gate.** Each tool is also run on just four members, where no
  group can reach five, and every group must come back hidden.
- **only the allowed keys come out.** Every answer has exactly a list of groups and a note.
- **nothing changes.** Every tool is marked read-only, and the data is identical after every call.

To try it in Claude Desktop, build it and add it to `claude_desktop_config.json`:

```
npm run build
```

```json
{
  "mcpServers": {
    "ridgeline-bouldering": {
      "command": "node",
      "args": ["/absolute/path/to/02-read-only-connector/dist/src/server.js"]
    }
  }
}
```

Then ask, for example: "Which weekdays are busiest at Ridgeline?" or "How many members are on
the youth plan?" (the second comes back hidden: there are only four).

## How it was measured

The real connector answers staff questions through 18 read-only tools: counts only, small groups
hidden, and no names, emails or payment details. That is the public figure for the real tool.
This example has four tools and claims no figures of its own.

## The project and its film

[A read-only connector on my portfolio site](https://d26w1xll8a7vpn.cloudfront.net/#projects-laces-connector),
where the film "Ask Laces" plays (captioned, no sound).
