# 90-second demo script

Open the live dashboard. Read in your own words; the timings are a guide.

**0:00 to 0:15. The question.**
"I took one month of real New York taxi payments: 3.5 million records, $89 million. The question is the one a finance team asks: can we trust this for revenue reporting?"

**0:15 to 0:35. The headline (point at the four tiles).**
"On a third of trips, the line items don't add up to the total charged. I also found $225k in refunds with no original sale. After quarantining those, trusted revenue is $89.22 million, and it reconciles to the feed to the cent."

**0:35 to 0:55. The insight (point at the bar chart).**
"The interesting part is that the errors cancel out. One vendor counts congestion fees twice, which pushes line items $1.7 million too high. Flex-fare trips arrive without itemised surcharges, which pushes them $1.5 million too low. Net, it looks like a $0.1 million rounding issue. Gross, it's $3.4 million of wrong numbers. So the fix is a definition: revenue comes from the total charged, not from adding up line items."

**0:55 to 1:15. The controls (scroll to "Where every dollar ends up" and "All checks").**
"Each finding is a dbt test with an owner, a priority and a tolerance. Nothing is deleted: suspect records go to quarantine with a reason. Three contract tests must pass, or the build fails: the feed equals revenue plus quarantine, the daily report ties out, and no orphan refund reaches revenue." Click MAP-01 to show the SQL.

**1:15 to 1:30. What it shows about me.**
"This is the work I do: find out where the numbers break, trace each break to a cause and an owner, and put controls in place so it can't happen silently again. The code is on GitHub, and one command rebuilds everything from the public file."

## Likely follow-up questions

- **How do you know vendor 1 double-counts?** For all 570,481 of those trips, the total matches exactly once the congestion and CBD fees aren't added a second time. No other vendor's rows behave like that.
- **Why not fix the line items?** We don't know the vendor's intent. The total charged is authoritative per the TLC dictionary, so revenue uses that and the definition question goes to the vendor.
- **What's still unexplained?** 66,562 trips (net +$0.13M). They're reported as an open item rather than forced into a cause.
- **How would this run in production?** dbt build on each new file, data checks as warnings routed to owners, contract checks as hard failures, and the issue list reviewed weekly.
