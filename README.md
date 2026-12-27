# RP Formatter & Autoclose for Lumiverse

Frontend-only Spindle extension. Needs no permissions. Settings live in the **RP Formatter** drawer tab.

## Formatting
Wraps narration in `*...*` and dialogue in `"..."`. It only ever **adds** `*` and `"`. Unless you turn on contractions, it never rewrites your words (a built-in check cancels the change if anything else would differ).
Left untouched: code blocks, inline code, HTML, `[brackets]`, `((OOC))`, links, list/heading lines, and anything already inside `*...*`, `**...**`, `"..."`. Running it twice changes nothing.

Examples (third person):
- `I love you, he said` -> `"I love you," *he said*`
- `Hey, come here. He walks over to you.` -> `"Hey, come here." *He walks over to you.*`

## Settings
| Toggle | What it does |
|---|---|
| Enabled | Main formatter switch (auto-close has its own) |
| Format my messages | Formats your message when you press send |
| Format character messages | Experimental, off by default |
| Wrap narration / dialogue | Turn either wrap off |
| Auto-close | `*` `**` `***` `~~` `` ` `` `"` `'` `(` `[` `{` `{{` |
| Narration perspective | Third / second / first person |
| Split speech and "said X" | Separates the speech tag from the quote |
| Use contractions | Off by default. "I am" becomes "I'm", "do not" becomes "don't" |
| Extra non-English words | Comma list, always treated as dialogue |
| Format last message | Button: formats the newest message right now |

## Auto-close
`*` gives `*|*`, again `**|**`, again `***|***`. Type the closer to step out. Select text and type an opener to wrap it. Backspace in an empty pair removes both. `'` after a word (it's) and `~` after a word (hey~) never pair.

## Honest limits
Narration vs dialogue is a heuristic (pronouns, interjections, speech verbs), not AI. Pick the right perspective. "Format my messages" hooks the send button/Enter key; "Format last message" and character messages use `ctx.chats.updateMessage`, whose exact signature isn't documented, so those may need adjusting.

GPL-3.0
