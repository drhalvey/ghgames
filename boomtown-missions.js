/* ===================================================================
   BOOMTOWN CHALLENGES: ten short Economics missions, each about one idea.
   Pure data and sums, no drawing. Needs BT (the engine in boomtown.html).
     BTM.make(BT, id, player)  -> a new game G with G.mis = { id, stars, over }
     BTM.check(BT, G)          -> [{ sh (short), tx, have, need, ok, end }] for the three stars
     BTM.after(BT, G)          -> what happened, in plain words
     BTM.finish(BT, G)         -> stop now and count the stars
   The seed is part of the mission, so everyone gets the same dice.
   =================================================================== */
var BTM = (function () {
  "use strict";
  var RITA = { name: "Robo Rita", style: "saver" }, COG = { name: "Captain Cog", style: "builder" }, BARRY = { name: "Bolt Barry", style: "bold" }, PAM = { name: "Pixel Pam", style: "trader" };
  function m(n) { n = Math.round(n); return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-AU"); }
  function cots(G) { var t = 0; for (var i in G.props) if (G.props[i].o === 0) t += G.props[i].h; return t; }
  function least(need, val) { return function (BT, G) { return [val(BT, G), need]; }; }          // reach at least
  function most(cap, val) { return function (BT, G) { var v = val(BT, G); return [v, cap, v <= cap, 1]; }; } // stay at or under
  var me = function (G) { return G.players[0]; }, worth = function (BT, G) { return BT.netWorth(G, 0); };
  var debt = function (BT, G) { return me(G).loan; }, cash = function (BT, G) { return me(G).cash + me(G).save; }, interest = function (BT, G) { return me(G).st.intPaid; };
  // what your places earn in a normal lap, minus the loan repayment
  function flow(BT, G) { var lp = BT.loanPayment(G, 0); return BT.incomeOf(G, 0) - 200 - lp.i - lp.back; }

  var LIST = [
    { id: "home", em: "🏡", name: "First home", lvl: 1, rounds: 10, seed: 8, idea: "Borrow for something that earns",
      brief: "You own Kwinana and have $130. Rockingham and Mandurah are for sale. Get the whole Sky set and put a cottage on every street.",
      tip: "A small loan now can bring rent in sooner. Don't spend it on toys.",
      me: { cash: 130, pos: 22, own: [[6, 0]] }, foes: [{ who: RITA, cash: 900, pos: 30, own: [[11, 0], [13, 1], [21, 0]] }, { who: COG, cash: 900, pos: 34, own: [[16, 1], [23, 0], [26, 0]] }],
      E: { rate: 6 }, shop: { list: [8, 9], toys: [{ em: "🎮", name: "Games console", cost: 170 }, { em: "🚲", name: "Fancy bike", cost: 140 }] },
      goals: [
        { sh: "Sky set with 3 cottages", tx: "Own all 3 Sky streets with a cottage on each", f: least(6, function (BT, G) { return [6, 8, 9].reduce(function (t, i) { return t + (G.props[i].o === 0 ? 1 + (G.props[i].h ? 1 : 0) : 0); }, 0); }) },
        { sh: "$150 cash at the end", tx: "Finish with at least $150 in cash", end: 1, money: 1, f: least(150, cash) },
        { sh: "No loan at the end", tx: "Finish owing the bank nothing", end: 1, money: 1, f: most(0, debt) }],
      lesson: "A loan is a tool. Used to finish something that earns rent, it can pay for itself. Used for treats, it just leaves you with a bill." },

    { id: "payoff", em: "🧾", name: "Pay it down", lvl: 1, rounds: 12, seed: 2, idea: "Debt costs you every single lap",
      brief: "You owe the bank $700 and your credit rating is only 2 stars, so your interest rate is high. Get rid of the whole loan.",
      tip: "Every $100 you pay back saves you interest on every lap that follows. Keep a little cash for rent.",
      me: { cash: 340, loan: 700, stars: 2, pos: 26, own: [[5, 0], [15, 0], [12, 0], [16, 1], [18, 1], [19, 1]] }, foes: [{ who: PAM, cash: 1200, pos: 8, own: [[24, 0], [31, 0], [8, 1]] }, { who: COG, cash: 1200, pos: 3, own: [[6, 1], [27, 0], [37, 0]] }],
      E: { rate: 6 }, shop: { list: [1, 3, 21], toys: [{ em: "🛥️", name: "Speedboat", cost: 260 }, { em: "📺", name: "Giant TV", cost: 180 }] },
      goals: [
        { sh: "Pay off the loan", tx: "Pay off the whole $700 loan", money: 1, f: most(0, debt) },
        { sh: "No missed repayments", tx: "Never miss a repayment", end: 1, f: most(0, function (BT, G) { return me(G).missed; }) },
        { sh: "$90 interest or less", tx: "Pay no more than $90 of interest in all", end: 1, money: 1, f: most(90, interest) }],
      lesson: "Paying back a loan early is a sure win. If a loan costs 13% a year, every $100 you pay back saves $13 a year, for as long as you would have owed it." },

    { id: "shock", em: "📈", name: "Rate shock", lvl: 2, rounds: 12, seed: 3, idea: "Fixed or variable?",
      brief: "You have a $1,000 variable loan. The Reserve Bank says it will keep raising interest rates. Don't let the loan eat all your money.",
      tip: "Look in the Bank: you can fix the rate, or pay some of the loan back before rates climb.",
      me: { cash: 350, loan: 1000, stars: 4, pos: 34, own: [[21, 1], [23, 1], [24, 1], [5, 0], [25, 0]] }, foes: [{ who: COG, cash: 1300, pos: 12, own: [[11, 1], [13, 0], [31, 0]] }, { who: PAM, cash: 1300, pos: 2, own: [[26, 1], [6, 0], [39, 0]] }],
      E: { rate: 4, infl: 5 }, shop: { list: [1, 3, 12] },
      script: [{ r: 2, rate: 5, tx: "Prices are rising fast. The Reserve Bank says there are more rate rises to come." }, { r: 4, rate: 7 }, { r: 6, rate: 9, tx: "Rates jump again! People with variable loans are feeling the squeeze." }, { r: 8, rate: 11 }, { r: 10, rate: 12 }],
      goals: [
        { sh: "Loan costs $130 or less", tx: "Finish with a loan that costs $130 or less each Payday", end: 1, money: 1, f: most(130, function (BT, G) { var lp = BT.loanPayment(G, 0); return lp.i + lp.back; }) },
        { sh: "$240 interest or less", tx: "Pay no more than $240 of interest in all", end: 1, money: 1, f: most(240, interest) },
        { sh: "Fortune of $1,700", tx: "Finish with a fortune of $1,700", end: 1, money: 1, f: least(1700, worth) }],
      lesson: "A variable loan follows the Reserve Bank up and down. Fixing costs a little more today, but nobody can surprise you. Owing less also means a rate rise hurts less." },

    { id: "boom", em: "🎢", name: "Boom and bust", lvl: 2, rounds: 10, seed: 1, idea: "Buy low, sell high",
      brief: "House prices are taking off. The estate agent will buy and sell places at today's price. Turn your $1,000 into more, and don't get caught when the boom ends.",
      tip: "Read the headlines. When everyone says prices can only go up, be careful.",
      me: { cash: 1000, pos: 0, own: [] }, foes: [{ who: BARRY, cash: 1500, pos: 14, own: [[5, 0], [12, 0], [28, 0]] }],
      E: { rate: 4, infl: 3 }, shop: { list: [6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24, 26, 27, 29], sell: 0.98 },
      script: [{ r: 2, mkt: 1.15, k: "boom", tx: "Mining boom! New jobs everywhere, and house prices start to climb." }, { r: 3, mkt: 1.35 }, { r: 4, mkt: 1.55, tx: "House prices jump again. Queues outside every home open." }, { r: 5, mkt: 1.75, rate: 5, tx: "Everyone says prices can only go up! Even the dog walker is buying houses." }, { r: 6, mkt: 1.8, rate: 6.5, tx: "The Reserve Bank raises rates. Some buyers are getting nervous." }, { r: 7, mkt: 1.15, k: "crash", tx: "CRASH! The boom is over and nobody wants to buy." }, { r: 8, mkt: 0.8, rate: 5 }, { r: 9, mkt: 0.7, rate: 3.5, tx: "Houses are the cheapest they've been in years." }, { r: 10, mkt: 0.9 }, { r: 11, mkt: 1.05, k: "boom", tx: "Buyers are coming back and prices recover." }],
      goals: [
        { sh: "Fortune of $1,700", tx: "Finish with a fortune of $1,700", end: 1, money: 1, f: least(1700, worth) },
        { sh: "Fortune of $2,300", tx: "Finish with a fortune of $2,300", end: 1, money: 1, f: least(2300, worth) },
        { sh: "Fortune of $2,900", tx: "Finish with a fortune of $2,900", end: 1, money: 1, f: least(2900, worth) }],
      lesson: "In a boom it feels like prices will rise forever. They don't. People who sell while others are excited, and buy while others are scared, usually do best." },

    { id: "crunch", em: "🏜️", name: "Credit crunch", lvl: 2, rounds: 10, seed: 2, idea: "Have cash ready before you need it",
      brief: "In round 7 the council wants $700 for new pipes. There are rumours that the bank is about to stop lending. Have the money ready, and keep your cottages.",
      tip: "Loans are easiest to get when you don't need them. Savings still count as cash you can reach.",
      me: { cash: 180, stars: 4, pos: 6, own: [[11, 1], [13, 1], [14, 1], [15, 0], [35, 0]] }, foes: [{ who: PAM, cash: 1200, pos: 6, own: [[6, 1], [21, 0], [37, 0]] }, { who: RITA, cash: 1200, pos: 25, own: [[1, 0], [27, 0], [31, 0]] }],
      E: { rate: 5, infl: 3 }, shop: { list: [16, 18, 3], toys: [{ em: "🏍️", name: "Shiny motorbike", cost: 200 }] },
      script: [{ r: 2, tx: "Banks overseas are in trouble. People wonder if ours will keep lending." }, { r: 4, cap: 0, k: "crunch", tx: "CREDIT CRUNCH! The bank has stopped lending to everyone." }, { r: 7, bill: 700, why: "new water pipes", tx: "The council pipe bill has arrived." }, { r: 9, cap: 0.6, k: "easy", tx: "The bank starts lending again, a little at a time." }],
      goals: [
        { sh: "$700 ready for the bill", tx: "Have the $700 ready (cash and savings) when the bill comes", end: 1, money: 1, f: function (BT, G) { return [G.billPaid != null ? (G.billPaid ? 700 : 0) : cash(BT, G), 700, !!G.billPaid]; } },
        { sh: "Keep 3 cottages", tx: "Keep all 3 of your cottages to the end", end: 1, f: function (BT, G) { return [Math.min(3, cots(G)), 3]; } },
        { sh: "Owe under $450", tx: "Finish owing less than $450", end: 1, money: 1, f: most(450, debt) }],
      lesson: "Banks lend happily when times are good and stop when times are bad, just when you need them. That's why sensible people keep some money ready." },

    { id: "gold", em: "🪙", name: "Gold rush", lvl: 3, rounds: 10, seed: 1, idea: "Gold earns nothing until you sell",
      brief: "Worry is spreading round the world and people are rushing to buy gold. Make a profit from the gold rush, and get out before it ends.",
      tip: "Gold pays no rent and no interest. You only make money if you sell for more than you paid.",
      me: { cash: 900, pos: 2, own: [[16, 1], [18, 1], [19, 1]] }, foes: [{ who: RITA, cash: 1200, pos: 20, own: [[21, 0], [23, 1], [37, 0]] }, { who: COG, cash: 1200, pos: 9, own: [[31, 0], [6, 1], [8, 1]] }],
      E: { rate: 4, infl: 4 }, shop: { list: [1, 3], toys: [{ em: "👑", name: "Gold crown (fake)", cost: 150 }] },
      script: [{ r: 2, gold: 112, k: "goldup", tx: "Trouble overseas. Careful people start to buy gold." }, { r: 3, gold: 128 }, { r: 4, gold: 150, k: "goldup", tx: "Gold fever! The price jumps again." }, { r: 5, gold: 172 }, { r: 6, gold: 185, tx: "Taxi drivers and hairdressers are all buying gold. Can it last?" }, { r: 7, gold: 176, tx: "The world feels a bit calmer today." }, { r: 8, gold: 118, k: "golddown", tx: "The panic is over! Gold tumbles." }, { r: 9, gold: 96 }, { r: 10, gold: 92 }],
      goals: [
        { sh: "$200 gold profit", tx: "Make $200 profit from selling gold", money: 1, f: least(200, function (BT, G) { return me(G).st.goldGain; }) },
        { sh: "Under half in gold", tx: "Never have more than half your fortune in gold", end: 1, pct: 1, f: most(50, function (BT, G) { return G.mis.peak || 0; }) },
        { sh: "$1,900 and no gold", tx: "Finish with no gold left and a fortune of $1,900", end: 1, money: 1, f: function (BT, G) { var w = worth(BT, G); return [w, 1900, w >= 1900 && !me(G).gold]; } }],
      lesson: "Gold can shoot up when people are scared, and fall when they calm down. It never pays rent. A slice of gold can be sensible. Everything in gold is a gamble." },

    { id: "debts", em: "⚖️", name: "Good debt, bad debt", lvl: 1, rounds: 12, seed: 1, idea: "What you borrow for matters",
      brief: "You've got $200, a good credit rating and lots of shiny things to buy. Use a loan to make money, not lose it.",
      tip: "Good debt buys something that pays you back. Bad debt buys something that just costs you.",
      me: { cash: 200, stars: 4, pos: 28, own: [[16, 1], [18, 1]] }, foes: [{ who: COG, cash: 1500, pos: 1, own: [[6, 0], [31, 0], [37, 0]] }, { who: PAM, cash: 1500, pos: 36, own: [[8, 0], [21, 0], [26, 0]] }, { who: BARRY, cash: 1500, pos: 5, own: [[1, 0], [3, 0]] }],
      E: { rate: 5 }, shop: { list: [19], toys: [{ em: "🛥️", name: "Jet ski", cost: 220 }, { em: "🎡", name: "Backyard funfair", cost: 300 }, { em: "🦖", name: "Robot dinosaur", cost: 150 }] },
      goals: [
        { sh: "$350 rent after costs", tx: "Borrow, then earn $350 more rent than you spend on interest and toys", money: 1, end: 1, f: function (BT, G) { var p = me(G); return [(p.st.everOwed || 0) >= 100 ? p.st.rentIn - p.st.intPaid - (p.toys || 0) : 0, 350]; } },
        { sh: "Rent 5 times interest", tx: "Collect at least 5 times more rent than you pay in interest", end: 1, f: function (BT, G) { var r = me(G).st.rentIn, i = me(G).st.intPaid; return [i ? Math.floor(r / i) : 0, 5]; } },
        { sh: "Fortune of $2,000", tx: "Finish with a fortune of $2,000", end: 1, money: 1, f: least(2000, worth) }],
      lesson: "Before you borrow, ask: will this pay me back? A cottage earns rent. A jet ski only costs money, and you're still paying for it after the fun has gone." },

    { id: "stars", em: "⭐", name: "Five star borrower", lvl: 1, rounds: 12, seed: 1, idea: "Trust is earned a payment at a time",
      brief: "Your credit rating is only 2 stars. Show the bank it can trust you: borrow a little, pay on time, and clear the loan.",
      tip: "Two repayments on time earn a star. Paying a loan right off after a Payday earns another. A missed payment loses one.",
      me: { cash: 260, stars: 2, pos: 29, own: [[6, 0], [8, 0], [25, 0]] }, foes: [{ who: RITA, cash: 1300, pos: 11, own: [[11, 1], [23, 1], [37, 0]] }, { who: COG, cash: 1300, pos: 19, own: [[16, 1], [31, 0], [1, 1]] }],
      E: { rate: 6 }, shop: { list: [9, 12], toys: [{ em: "🥁", name: "Drum kit", cost: 160 }] },
      goals: [
        { sh: "4 star rating", tx: "Reach a 4 star credit rating", f: least(4, function (BT, G) { return me(G).stars; }) },
        { sh: "5 star rating", tx: "Reach all 5 stars", f: least(5, function (BT, G) { return me(G).stars; }) },
        { sh: "$60 interest or less", tx: "Pay no more than $60 of interest in all", end: 1, money: 1, f: function (BT, G) { var i = me(G).st.intPaid; return [i, 60, i <= 60 && (me(G).st.everOwed || 0) > 0]; } }],
      lesson: "A bank can't see if you're honest, so it looks at what you did last time. Small loans, paid on time, make the next loan cheaper." },

    { id: "landlord", em: "🔑", name: "The landlord", lvl: 2, rounds: 10, seed: 8, idea: "Cash flow: money in minus money out",
      brief: "Being a landlord only works if the rent coming in is bigger than the loan payments going out. Build places that earn more each lap than they cost.",
      tip: "The tracker shows your cash flow for a normal lap. The third cottage on a whole set makes the biggest jump.",
      me: { cash: 560, stars: 4, loan: 200, pos: 4, own: [[16, 0], [18, 0], [5, 0], [26, 0]] }, foes: [{ who: PAM, cash: 1500, pos: 16, own: [[21, 0], [11, 1], [37, 0]] }, { who: COG, cash: 1500, pos: 24, own: [[1, 1], [3, 1], [31, 0]] }],
      E: { rate: 5, infl: 3 }, shop: { list: [19, 27, 29, 12, 28, 39], toys: [] },
      script: [{ r: 5, rate: 6 }],
      goals: [
        { sh: "$250 a lap cash flow", tx: "Earn $250 more a lap than your loan costs", end: 1, money: 1, f: least(250, flow) },
        { sh: "$400 a lap cash flow", tx: "Earn $400 more a lap than your loan costs", end: 1, money: 1, f: least(400, flow) },
        { sh: "$200 cash at the end", tx: "Finish with at least $200 in cash", end: 1, money: 1, f: least(200, cash) }],
      lesson: "Owning lots of places isn't the same as making money. What counts is what's left each lap after the bank has been paid. That's called cash flow." },

    { id: "barry", em: "🚀", name: "Beat Bolt Barry", lvl: 2, rounds: 12, seed: 8, idea: "Big loans make good times great and bad times terrible",
      brief: "Bolt Barry has borrowed as much as he can and he's far ahead. But the good times are about to end. Finish richer than Barry.",
      tip: "When prices fall, Barry's loan stays just as big. Keep some cash and buy when things are cheap.",
      me: { cash: 900, stars: 4, pos: 0, own: [[6, 1], [8, 1], [9, 1]] },
      foes: [{ who: BARRY, cash: 560, loan: 2000, stars: 3, pos: 12, own: [[26, 2], [27, 2], [29, 2], [31, 0], [32, 0], [15, 0], [25, 0], [21, 0], [23, 0]] }],
      E: { rate: 4, infl: 5, mkt: 1.35 }, shop: { list: [11, 13, 14, 16, 18, 19, 5, 35], toys: [{ em: "🏎️", name: "Sports car like Barry's", cost: 350 }] },
      script: [{ r: 2, mkt: 1.45, tx: "House prices hit another record. Barry says loans are free money!" }, { r: 3, mkt: 1.5, rate: 5 }, { r: 4, mkt: 1.35, rate: 6.5, tx: "The Reserve Bank raises rates again. The boom is running out of puff." }, { r: 5, mkt: 1, rate: 8, k: "crash", tx: "House prices tumble! Banks are asking for their money back." }, { r: 6, mkt: 0.8 }, { r: 7, mkt: 0.7, rate: 7, tx: "Bargains everywhere, for anyone who still has cash." }, { r: 9, mkt: 0.8, rate: 5 }, { r: 10, mkt: 0.95 }, { r: 11, mkt: 1.1, k: "boom", tx: "Things are looking up again." }],
      goals: [
        { sh: "Richer than Barry", tx: "Finish richer than Barry", end: 1, money: 1, f: function (BT, G) { var b = G.players[1].out ? 0 : BT.netWorth(G, 1), w = worth(BT, G); return [w, b, w > b]; } },
        { sh: "Fortune of $1,900", tx: "Finish with a fortune of $1,900", end: 1, money: 1, f: least(1900, worth) },
        { sh: "Never owe over $300", tx: "Never owe more than $300", end: 1, money: 1, f: most(300, function (BT, G) { return me(G).st.everOwed || 0; }) }],
      lesson: "Borrowed money makes gains bigger and losses bigger too. When prices fell, Barry still owed every dollar. The player with cash gets to shop in the sale." }
  ];
  function get(id) { return LIST.filter(function (x) { return x.id === id; })[0]; }

  function make(BT, id, who, seed) {
    var M = get(id); who = who || {};
    var toks = BT.TOKENS.map(function (t) { return t.id; }).filter(function (t) { return t !== (who.tok || "roo"); });
    var G = BT.newGame({ mode: "econ", lvl: M.lvl, seed: seed || M.seed, rounds: M.rounds, goals: false, events: false, growth: false, votes: false, insure: !!M.insure, auction: false,
      players: [{ name: who.name || "Player", tok: who.tok || "roo", kind: "human" }].concat(M.foes.map(function (f, k) { return { name: f.who.name, tok: toks[k], kind: "ai", ai: 1, style: f.who.style }; })) });
    [M.me].concat(M.foes).forEach(function (o, s) {
      var p = G.players[s]; p.cash = o.cash; p.pos = o.pos || 0; p.loan = o.loan || 0; p.stars = o.stars || 3; p.gold = o.gold || 0; p.st.everOwed = p.loan; p.loanLap = p.loan ? -1 : null;
      if (s) p.calm = 1; // rivals only roll and pay rent, so the result is about your choices
      o.own.forEach(function (q) { var pr = G.props[q[0]]; pr.o = s; pr.h = q[1]; if (q[1] === 5) G.towers--; else G.houses -= q[1]; });
    });
    Object.assign(G.E, { mkt: 1, goldPx: 100, infl: 2.5 }, M.E); G.E.hist = [{ r: 1, rate: G.E.rate, mkt: G.E.mkt, gold: G.E.goldPx }];
    G.script = M.script || []; G.shop = JSON.parse(JSON.stringify(M.shop)); G.mis = { id: id, stars: 0, start: BT.netWorth(G, 0) };
    G.nw = [G.players.map(function (p, s) { return BT.netWorth(G, s); })];
    G.log = [{ m: M.name + ": " + M.brief, w: -1 }];
    return G;
  }
  function check(BT, G) {
    var M = get(G.mis.id);
    return M.goals.map(function (g) { var r = g.f(BT, G); return { sh: g.sh, tx: g.tx, have: r[0], need: r[1], ok: !G.players[0].out && (r.length > 2 ? r[2] : r[0] >= r[1]), end: !!g.end, money: !!g.money, pct: !!g.pct, max: !!r[3] }; });
  }
  // the first star is the mission itself; the others only count once you have it
  function score(BT, G) { var c = check(BT, G); return c[0].ok ? 1 + (c[1].ok ? 1 : 0) + (c[2].ok ? 1 : 0) : 0; }
  function watch(BT, G) {
    var M = get(G.mis.id), p = G.players[0], X = G.mis; if (!M) return;
    p.st.everOwed = Math.max(p.st.everOwed || 0, p.loan);
    if (p.gold) X.peak = Math.max(X.peak || 0, Math.round(p.gold * G.E.goldPx / Math.max(1, BT.netWorth(G, 0)) * 100));
    if (p.fix) X.fix = p.fix.rate;
    var w = BT.netWorth(G, 0); if (w > (X.top || 0)) { X.top = w; X.topR = G.round; }
    if (X.over) return;
    var c = check(BT, G), done = c.every(function (g) { return g.ok; }) && !G.pending && M.goals.every(function (g) { return !g.end; });
    if (!(G.over || p.out || done)) return;
    finish(BT, G);
  }
  function finish(BT, G) {
    G.mis.over = 1; G.mis.stars = score(BT, G);
    if (!G.over) G.ev.push({ k: "over", s: 0, n: ++G.seq });
    G.over = true; G.phase = "over"; G.pending = null; G.winner = G.mis.stars ? 0 : -1;
  }
  // what happened, told back in plain words
  function after(BT, G) {
    var p = G.players[0], X = G.mis, L = [], end = BT.netWorth(G, 0), st = p.st, id = X.id;
    if (p.out) return ["You owed more than you could raise, so you went bankrupt. Keeping some cash back gives you time to fix a problem."];
    L.push("Your fortune went from " + m(X.start) + " to " + m(end) + "." + ((id === "boom" || id === "barry") && X.top > end + 100 ? " It was as high as " + m(X.top) + " in round " + X.topR + ", before prices fell." : ""));
    if (p.toys) L.push("You spent " + m(p.toys) + " on treats. They were fun, but they never paid you a cent.");
    if (id === "home") { var n = [6, 8, 9].filter(function (i) { return G.props[i].o === 0; }).length; L.push(n === 3 ? "You own the whole Sky set, so the rent there is doubled, and cottages push it higher still." : "You own " + n + " of the 3 Sky streets. With the loan the bank offered, you could have bought the rest."); }
    if (id === "shock") L.push(X.fix ? "You fixed your loan at " + X.fix + "%. The variable rate ended up at " + BT.varRate(G, 0) + "%." : p.loan > 0 ? "You stayed on the variable rate, and it climbed to " + BT.loanRate(G, 0) + "%." : "You paid the whole loan off, so the rate rises couldn't touch you.");
    if (id === "crunch") L.push(G.billPaid ? "When the bill came, the money was already there. No panic." : "When the bill came you didn't have enough ready, and by then the bank had stopped lending.");
    if (id === "gold") L.push(st.goldGain > 0 ? "You made " + m(st.goldGain) + " by selling gold for more than you paid." : p.gold ? "You still hold " + p.gold + " oz of gold, and the price has fallen." : st.goldGain < 0 ? "You sold your gold for " + m(-st.goldGain) + " less than you paid." : "You didn't make any money from gold.");
    if (id === "stars") L.push("Your credit rating finished on " + p.stars + " star" + (p.stars > 1 ? "s" : "") + "." + (p.stars < 4 ? " You need a loan to show the bank you can pay one back." : " Now the bank will lend to you at a lower rate."));
    if (id === "landlord") L.push("In a normal lap your places now earn about " + m(BT.incomeOf(G, 0) - 200) + ", and the loan costs " + m(BT.incomeOf(G, 0) - 200 - flow(BT, G)) + ".");
    if (id === "barry") { var b = G.players[1]; L.push(b.out ? "Barry went bankrupt. His loan was too big when prices fell." : "Barry finished with " + m(BT.netWorth(G, 1)) + ", still owing " + m(b.loan) + ", after paying " + m(b.st.intPaid) + " of interest."); }
    if (st.intPaid) L.push("You paid " + m(st.intPaid) + " of interest" + (p.missed ? " and missed " + p.missed + " repayment" + (p.missed > 1 ? "s" : "") : "") + "." + (st.rentIn ? " Your places brought in " + m(st.rentIn) + " of rent." : ""));
    else if (st.rentIn) L.push("Your places brought in " + m(st.rentIn) + " of rent.");
    var c = check(BT, G); if (!X.stars && (c[1].ok || c[2].ok)) L.push("The other stars only count once you've won the first one.");
    if (!X.stars) L.push("Have another go. You know what's coming now!");
    return L;
  }
  return { LIST: LIST, get: get, make: make, check: check, score: score, watch: watch, finish: finish, after: after };
})();
if (typeof BT !== "undefined" && BT.HOOK) BT.HOOK.mission = function (G) { BTM.watch(BT, G); };
if (typeof module !== "undefined") module.exports = BTM;
