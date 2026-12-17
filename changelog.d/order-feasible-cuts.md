### Fixed

#### The purchase order buys enough stock bars to cut every piece (2026-11-30)

Each pour's stock bars were its steel weight, with waste, divided by a stock bar's weight, so four 7 m pieces with 10 % waste were ordered as three 12 m bars. A pour now orders the larger of the bars its pieces are cut from, mark by mark as the bar schedule cuts them, and the weight with waste. The total is the sum of the pours' orders.
