# Members told from their other end

Reversing a member (I ↔ J) changes which end is called I and nothing else. In PRO it also changed the structure, and in Basic it did in two cases.

| What the member has | What reversing it in PRO did | In Basic |
|---|---|---|
| Holds stated on one flange | read on the other flange | right |
| A section turned 20° | turned 20° the other way | right |
| A tee | upside down | right |
| A channel, or another section open to one side | right way up, open to the other side | open to the other side |
| An offset along its axis, with loads over part of the member | loads moved by the difference between the two rigid lengths | the same |

Reversed now, the member keeps its section, its flanges and its loads where they were. Reversing it twice gives back the member as it was.

The same is done when members are mirrored or turned with the Move tools: a channel that has to be turned over to stay open to its side keeps the holds on the flange that had them.

## Members reversed before

They stay as they were saved, because the project does not record that a member was reversed. The re-check notice is shown to projects with members that carry a local y axis as the old reversal left it and have holds on a flange, a turned or asymmetric section, or an offset along their axis. Check their section, their holds and their partial loads, and solve again.

## Other fixes to the same readings

- A beam rolled 90° or 270° with a uniform load and a couple in its local axes could have its analysis refused as out of balance. The reactions were right.
- Members with loads over part of their length could fail to solve, or give no extreme of their diagram, by a rounding of the last digit.
- The bending coefficient Cb of AISC 360 and ABNT NBR 8800 fell to 1 when the distance between holds came out different by a rounding. The result was conservative.
- The 3D diagram of a member with a very small negative value could be drawn on the other side.
