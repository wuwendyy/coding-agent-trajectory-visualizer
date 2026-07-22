# Metrics Guide: What Every Number Means

This guide explains exactly how each statistic in the Coding Agent Trajectory Visualizer is computed, so nothing has to be guessed. Everything is calculated locally from files already on your machine; the extension makes no API calls of its own.

Data sources:

- **Session logs (JSONL):** `~/.claude/projects/<project>/<session-id>.jsonl` for Claude Code, `~/.codex/sessions/**` for Codex. Written by the agents themselves.
- **API captures (optional):** `~/.claude/recorder/captures/`, written by this extension's capture proxy when you turn capture on. Only calls made while capture was on exist here.

---

## Session View (Timeline tab)

| Stat | Meaning |
| --- | --- |
| Turns | Conversation turns. One turn = one of your prompts plus everything the agent did until your next prompt. |
| User Prompts | Messages you typed (tool results and internal meta messages are not counted). |
| Conversation Calls | Assistant messages in the log, which correspond to API responses in this conversation. One prompt often produces several: think, call a tool, read the result, respond. |
| Tool Calls | Number of tool invocations (Read, Edit, Bash, ...). |
| Thinking Blocks | Extended-reasoning blocks. "(N hidden)" counts blocks whose text Anthropic returned only as an encrypted signature; the reasoning happened and was billed, but cannot be displayed. |
| Output Tokens | Tokens the model generated, summed from the per-response usage records. Includes thinking tokens. |
| New Input Tokens | Non-cached input tokens summed across calls. |
| Cache Read / Write Tokens | Tokens served from the prompt cache (charged ~0.1x input price) and written to it (~1.25x). |
| Total API Calls | Captured calls for this session (proxy must have been on). "Auxiliary" calls are internal Claude Code requests such as title generation. |
| Est. Cost | Token counts multiplied by current Anthropic list prices per detected model tier. An estimate, not a bill: subscription plans (Pro/Max) do not bill per token, and the actual mix of models per call can vary. |
| Session Duration | Wall-clock time from the first to the last event in the log, including time you spent away. |

Timeline concepts:

- **Agent process:** inside a turn, every step between your prompt and the final response (tool calls, tool results, thinking, interim messages), grouped so you can collapse it.
- **Final Response:** the terminal assistant message in the turn when it contains text and does not continue into tool use. Turns that end on a tool call/result, thinking-only step, interruption, or session end say so explicitly.
- **Day separators / Show-Jump date selector:** shown when a session spans more than one calendar day (local time). Show filters to one date; Jump keeps the full session and moves to that date.
- **Idle markers:** shown when 30+ minutes passed between the end of one turn and your next prompt.

---

## Dashboard

### Totals

| Stat | Meaning |
| --- | --- |
| Sessions | Session files analyzed. Files over 64 MB or with no conversation are skipped (the header says how many). Subagent files are not double-counted. |
| Active days | Calendar days (local time) with at least one real user prompt. Assistant events, tool events, and recorded commands do not create an active day. |
| Current streak | Consecutive prompt-active days ending today or yesterday. |
| Longest streak | Longest run of consecutive active days ever. |
| Turns / Your prompts / Tool calls / Output tokens | Same definitions as the session view, summed over all analyzed sessions. |
| Est. cost (Claude) | Sum of per-session cost estimates. Codex (OpenAI) sessions are excluded because the extension only ships an Anthropic price table. |

### Runtime Rank

Runtime Rank uses **Recorded Agent Work Time**, calculated consistently for Claude Code and Codex:

```
turn work time = timestamp of the last assistant or tool-result event
               - timestamp of the real user prompt that started the turn
```

The total excludes time between turns, so leaving a terminal open or returning days later does not add time. Turns without a measurable agent event add nothing. A single turn is capped at four hours to prevent suspended machines, corrupt clocks, or incomplete logs from dominating the rank.

Runtime Rank uses a nonlinear growth curve inspired by the classic QQ level system. Level `N` requires:

```
recorded work hours = N² + 4N
```

This keeps the first mark reachable while making later ranks progressively harder: moving from level `N` to `N + 1` takes `2N + 5` additional recorded hours. Rank marks use a base-four merge system: four Stars become one Moon, four Moons become one Sun, and four Suns become one Crown. The displayed marks are the complete base-four composition of the current level, so level 27 appears as one Sun, two Moons, and three Stars.

| Mark | Level | Recorded work time required |
| --- | ---: | ---: |
| Star | 1 | 5 hours |
| Moon | 4 | 32 hours |
| Sun | 16 | 320 hours |
| Crown | 64 | 4,352 hours |

### Longest Completed Turn by Agent

The Claude Code and Codex comparison cards each keep one longest completed-turn record:

```
completed turn duration = timestamp of the Final Response
                        - timestamp of the real prompt that started the turn
```

This is the full wall-clock run, including model responses, thinking, tool calls, tool results, and verification before the Final Response. A turn must contain a Final Response to qualify; interrupted turns and turns ending on tool use are excluded. Durations under 200 ms are treated as timestamp artifacts. An unexplained gap above 30 minutes disqualifies the run as likely paused or resumed, but a long gap between a matching tool call and tool result still counts because the tool remained in flight. There is no four-hour ceiling, so a continuously active overnight task can hold the record. Click the record to open its source session.

### Achievements

Each achievement has seven permanent levels. Reaching a threshold upgrades the same card and immediately starts progress toward the next threshold. The progress bar covers only the interval between the last completed level and the next one. Hover a card to see all seven thresholds.

| Achievement | I | II | III | IV | V | VI | VII |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Seasoned Regular (active days) | 3 | 7 | 30 | 100 | 365 | 1K | 2.5K |
| Prompt Archive (all prompts) | 100 | 500 | 2.5K | 10K | 50K | 250K | 1M |
| Automation Veteran (all tool calls) | 100 | 1K | 5K | 25K | 100K | 500K | 2M |
| Night Owl / Early Bird (prompts in each time range) | 10 | 50 | 250 | 1K | 5K | 25K | 100K |
| Novelist (longest prompt characters) | 1K | 5K | 25K | 100K | 500K | 1M | 2.5M |
| Marathon Thread (turns in one session) | 10 | 25 | 50 | 100 | 250 | 500 | 1K |
| Long Haul (active dates in one session) | 2 | 3 | 7 | 14 | 30 | 90 | 365 |
| Model Hopper (distinct models) | 2 | 3 | 5 | 8 | 12 | 20 | 32 |
| Token Engine (output tokens) | 100K | 1M | 5M | 25M | 100M | 500M | 2B |
| Agent Relay (projects used with both agents) | 1 | 3 | 10 | 25 | 50 | 100 | 250 |
| Project Circuit (projects in one day) | 2 | 3 | 5 | 8 | 12 | 20 | 32 |
| Prompt Sprint (prompts in one day) | 10 | 25 | 50 | 100 | 250 | 500 | 1K |
| Tool-Intensive Session (tool calls in one session) | 25 | 100 | 500 | 1K | 2.5K | 5K | 10K |

All calculations are local; nothing is uploaded.

### Session Calendar

A session appears on **every** local date when you sent at least one real prompt, so a three-day session can appear on all three days even if it was created earlier. The number in a cell is the total prompts sent that day; color intensity is relative to the most prompt-heavy day of that month. The day list shows each contributing session, its first and last prompt times, and its prompt count.

### Model Response Time (from session logs)

For each API response, the log records when the response was written. The extension measures:

```
response time = (timestamp of the response's first log event)
              - (timestamp of the event just before it: your prompt or a tool result)
```

Rules applied:

- Multi-part responses (one API call logged as several events sharing a requestId) are counted **once**.
- Deltas under 200 ms are dropped (log-write artifacts, not real API time).
- Deltas over 30 minutes are dropped (usually a resumed session, not one response).

This includes network and queueing time, so treat it as "how long I actually waited", not a pure model benchmark. It is consistent across models, which is what makes the comparison meaningful.

**Effort level rows:** Claude Code records `/effort` commands in the session log. Responses after `/effort max` count toward "max", and so on. Responses in sessions where `/effort` was never used count as "default". The effort setting is per session, so this attribution is exact within a session.

### Captured API Timing (proxy)

Shown only if you have captures. These numbers come from the proxy measuring the actual HTTP request:

- **TTFT (time to first token):** from sending the request to receiving the first streamed chunk. This is the true "how fast did it start answering".
- **Call duration:** the full request, start to last byte.

More precise than the log-derived numbers above, but only covers calls made while capture was on.

### Your Habits

| Stat | Meaning |
| --- | --- |
| Time between turns | From the agent finishing a turn to you sending the next prompt, averaged. Gaps over 4 hours are treated as "you left" and excluded. A mix of reading time, thinking time, and short breaks. |
| Prompt length | Characters in your typed prompts. The token estimate divides by 4. |
| Model reply length | Characters in the model's text responses (tool output not included). |
| Prompts by hour | Your prompts bucketed by local hour of day. |

### Frequent Words

Word frequencies from your prompts, the model's responses, or both. Before counting, the extension removes code blocks, inline code, URLs, and LaTeX commands, then drops ~200 common English stopwords and words shorter than 3 letters. Chinese text is counted as whole contiguous phrases (no segmentation), so treat those as approximate. Only words appearing at least twice are shown; the top 80 are displayed, sized by log-frequency.

---

## Known limits, stated plainly

- Response time from logs is an upper bound on model speed (it includes network and client overhead).
- Cost is an estimate from list prices; subscription usage does not bill per token.
- A session file's model can change mid-session (`/model`); each response is attributed to the model that actually produced it.
- Codex sessions have no requestId in their logs, so their response dedup is approximate, and they are excluded from cost.
- Recorded Agent Work Time is reconstructed from log timestamps. It is a consistent activity measure, not billing time or proof that the model was computing continuously for every recorded second.
- Word counts for Chinese are phrase-based, not dictionary-segmented.
