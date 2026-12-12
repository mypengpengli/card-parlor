/* Local three-player mode. Reuse deck utilities, keep realm scoring isolated. */
(function(E){
  'use strict';
  const {rank,sort,copy,rng,shuffle,deck,groups}=E;
  const names = { single: "单张", pair: "对子", triple: "三张", triple1: "三带一", triple2: "三带二", straight: "顺子", pairs: "连对", plane: "飞机", plane1: "飞机带单", plane2: "飞机带对", four1: "四带二", four2: "四带两对", bomb: "炸弹", rocket: "王炸" };
  function classify(cards, target = null) {
    if (!cards.length || new Set(cards).size !== cards.length || cards.some((x) => !Number.isInteger(x) || x < 0 || x > 53)) return null;
    const g = groups(cards), n = cards.length, counts = g.map((x) => x[1].length);
    const mk = (type, high, len = 1) => ({ type, high, len, n, label: names[type] });
    if (n === 2 && cards.includes(52) && cards.includes(53)) return mk("rocket", 17);
    if (g.length === 1) return n <= 4 ? mk(["", "single", "pair", "triple", "bomb"][n], g[0][0]) : null;
    const triple = g.find((x) => x[1].length === 3), four = g.find((x) => x[1].length === 4);
    if (n === 4 && triple) return mk("triple1", triple[0]);
    if (n === 5 && triple && counts.includes(2)) return mk("triple2", triple[0]);
    if (n === 6 && four) return mk("four1", four[0]);
    if (n === 8 && four && g.length === 3 && counts.filter((x) => x === 2).length === 2) return mk("four2", four[0]);
    const consecutive = g.every((x, i) => !i || x[0] === g[i - 1][0] + 1) && g[g.length - 1][0] <= 14;
    if (consecutive && counts.every((x) => x === 1) && n >= 5) return mk("straight", g[g.length - 1][0], g.length);
    if (consecutive && counts.every((x) => x === 2) && n >= 6) return mk("pairs", g[g.length - 1][0], g.length);
    const planes = [];
    for (const [type, unit] of [["plane", 3], ["plane1", 4], ["plane2", 5]]) {
      const len = n / unit;
      if (!Number.isInteger(len) || len < 2) continue;
      for (let start = 3; start + len - 1 <= 14; start++) {
        const main = g.filter((x) => x[0] >= start && x[0] < start + len);
        if (main.length !== len || main.some((x) => x[1].length !== 3)) continue;
        const rest = g.filter((x) => x[0] < start || x[0] >= start + len);
        if (type === "plane" && rest.length === 0 || type === "plane1" && rest.reduce((s, x) => s + x[1].length, 0) === len || type === "plane2" && rest.length === len && rest.every((x) => x[1].length === 2)) planes.push(mk(type, start + len - 1, len));
      }
    }
    return planes.find((c) => target && beats(c, target)) || planes[0] || null;
  }
  function beats(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (a.type === "rocket") return b.type !== "rocket";
    if (b.type === "rocket") return false;
    if (a.type === "bomb" && b.type !== "bomb") return true;
    return a.type === b.type && a.n === b.n && a.len === b.len && a.high > b.high;
  }
  function choose(a, n, fn, start = 0, b = []) {
    if (n === 0) {
      fn(b.slice());
      return;
    }
    for (let i = start; i <= a.length - n; i++) {
      b.push(a[i]);
      choose(a, n - 1, fn, i + 1, b);
      b.pop();
    }
  }
  function rankChoices(g, n, paired, fn, i = 0, acc = []) {
    if (n === 0) {
      fn(acc.slice());
      return;
    }
    if (i === g.length) return;
    const max = paired ? Math.min(n, g[i][1].length >= 2 ? 1 : 0) : Math.min(n, g[i][1].length);
    for (let k = 0; k <= max; k++) {
      const extra = g[i][1].slice(0, paired ? k * 2 : k);
      rankChoices(g, n - k, paired, fn, i + 1, acc.concat(extra));
    }
  }
  function moves(hand, target = null) {
    const out = [], seen = /* @__PURE__ */ new Set(), g = groups(hand), by = new Map(g);
    function add(ids) {
      const c = classify(ids, target);
      if (!c || !beats(c, target)) return;
      const key = ids.map(rank).sort((a, b) => a - b).join(",");
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ cards: sort(ids), ...c });
    }
    for (const [r, cs] of g) {
      for (let n = 1; n <= Math.min(cs.length, 4); n++) add(cs.slice(0, n));
      if (cs.length >= 3) {
        const others = g.filter((x) => x[0] !== r);
        for (const [, v] of others) {
          add(cs.slice(0, 3).concat(v.slice(0, 1)));
          if (v.length >= 2) add(cs.slice(0, 3).concat(v.slice(0, 2)));
        }
      }
      if (cs.length === 4) {
        const others = g.filter((x) => x[0] !== r);
        rankChoices(others, 2, false, (w) => add(cs.concat(w)));
        rankChoices(others, 2, true, (w) => add(cs.concat(w)));
      }
    }
    if (hand.includes(52) && hand.includes(53)) add([52, 53]);
    for (let count = 1; count <= 3; count++) for (let start = 3; start <= 14; start++) {
      let ids = [];
      for (let end = start; end <= 14; end++) {
        const cs = by.get(end);
        if (!cs || cs.length < count) break;
        ids = ids.concat(cs.slice(0, count));
        const len = end - start + 1;
        if (len < (count === 1 ? 5 : count === 2 ? 3 : 2)) continue;
        add(ids);
        if (count === 3) {
          const other = g.filter((x) => x[0] < start || x[0] > end);
          rankChoices(other, len, false, (w) => add(ids.concat(w)));
          rankChoices(other, len, true, (w) => add(ids.concat(w)));
        }
      }
    }
    return out.sort((a, b) => a.n - b.n || a.high - b.high);
  }
  function strength(hand) {
    return hand.reduce((s, id) => s + Math.max(0, rank(id) - 11) * 0.7, 0) + groups(hand).filter((x) => x[1].length === 4).length * 5;
  }
  function newDD(seed) {
    const random = rng(seed), d = shuffle(deck(), random), start = Math.floor(random() * 3);
    return { mode: "dd", seed, phase: "bid", hands: [sort(d.slice(0, 17)), sort(d.slice(17, 34)), sort(d.slice(34, 51))], bottom: d.slice(51), turn: start, start, bidCount: 0, firstCaller: null, candidate: null, finalBid: false, bids: [null, null, null], bidFactor: 1, doubles: [1, 1, 1], landlord: null, last: null, passes: 0, table: [null, null, null], played: [[], [], []], playCounts: [0, 0, 0], bombs: 0, log: [], winner: null, scores: null, spring: false };
  }
  function log(s, text, cards = [], player = null) {
    s.log.push({ text, cards: cards.slice(), player });
    if (s.log.length > 180) s.log.shift();
  }
  function settleBid(s) {
    s.landlord = s.candidate;
    s.hands[s.landlord] = sort(s.hands[s.landlord].concat(s.bottom));
    s.phase = "double";
    s.turn = 0;
    log(s, "地主已定，亮出三张底牌", s.bottom, s.landlord);
  }
  function bid(s, player, yes) {
    if (s.phase !== "bid" || s.turn !== player) throw Error("还没轮到你叫牌");
    const rob = s.candidate !== null;
    s.bids[player] = yes ? rob ? "抢地主" : "叫地主" : rob ? "不抢" : "不叫";
    log(s, s.bids[player], [], player);
    if (yes) {
      if (rob) s.bidFactor *= 2;
      else s.firstCaller = player;
      s.candidate = player;
    }
    if (s.finalBid) {
      settleBid(s);
      return;
    }
    s.bidCount++;
    if (s.bidCount < 3) {
      s.turn = (player + 1) % 3;
      return;
    }
    if (s.candidate === null) {
      s.phase = "redeal";
      return;
    }
    if (s.candidate !== s.firstCaller) {
      s.finalBid = true;
      s.turn = s.firstCaller;
      return;
    }
    settleBid(s);
  }
  function doubleDD(s, yes, difficulty = 1) {
    if (s.phase !== "double") throw Error("当前不是加倍阶段");
    s.doubles = [yes ? 2 : 1, ...[1, 2].map((i) => strength(s.hands[i]) > (difficulty === 2 ? 11 : 15) ? 2 : 1)];
    s.phase = "play";
    s.turn = s.landlord;
    log(s, "开始出牌");
  }
  function factor(s) {
    return s.bidFactor * 2 ** s.bombs * (s.spring ? 2 : 1);
  }
  function play(s, player, ids) {
    if (s.phase !== "play" || s.turn !== player) throw Error("还没轮到你");
    if (ids.length === 0) {
      if (!s.last || s.last.player === player) throw Error("你有出牌权，必须出牌");
      s.passes++;
      s.table[player] = { pass: true };
      log(s, "不出", [], player);
      if (s.passes === 2) {
        s.turn = s.last.player;
        s.last = null;
        s.passes = 0;
        s.table = [null, null, null];
      } else s.turn = (player + 1) % 3;
      return;
    }
    if (ids.some((x) => !s.hands[player].includes(x))) throw Error("手牌中没有这些牌");
    const c = classify(ids, s.last && s.last.combo);
    if (!beats(c, s.last && s.last.combo)) throw Error(c ? "需要相同牌型且更大" : "这些牌不能一起出");
    s.hands[player] = s.hands[player].filter((x) => !ids.includes(x));
    s.played[player].push(...ids);
    s.playCounts[player]++;
    s.table[player] = { cards: ids.slice(), combo: c };
    s.last = { player, combo: c, cards: ids.slice() };
    s.passes = 0;
    if (c.type === "bomb" || c.type === "rocket") s.bombs++;
    log(s, c.label, ids, player);
    if (!s.hands[player].length) {
      s.winner = player;
      s.phase = "over";
      const landlordWin = player === s.landlord;
      s.spring = landlordWin ? s.playCounts.every((n, i) => i === s.landlord || n === 0) : s.playCounts[s.landlord] === 1;
      s.scores = [0, 0, 0];
      for (let i = 0; i < 3; i++) if (i !== s.landlord) {
        const v = 10 * factor(s) * s.doubles[i] * s.doubles[s.landlord] * (landlordWin ? 1 : -1);
        s.scores[s.landlord] += v;
        s.scores[i] -= v;
      }
      log(s, s.spring ? landlordWin ? "春天！" : "反春！" : "本局结束");
      return;
    }
    s.turn = (player + 1) % 3;
  }
  function ddView(s, p) {
    return { hand: s.hands[p].slice(), counts: s.hands.map((x) => x.length), landlord: s.landlord, last: copy(s.last), played: copy(s.played), bottom: s.landlord === null ? [] : s.bottom.slice(), player: p };
  }
  function residue(hand) {
    const g = groups(hand);
    return g.reduce((n, [r, v]) => n + (v.length === 1 ? 1.35 : v.length === 2 ? 0.8 : v.length === 3 ? 0.4 : 0.05) + (r < 10 ? 0.08 : 0), 0);
  }
  function aiMove(view, difficulty = 1) {
    const legal = moves(view.hand, view.last && view.last.combo);
    if (!legal.length) return [];
    const finish = legal.find((x) => x.n === view.hand.length);
    if (finish) return finish.cards;
    const ally = view.last && view.player !== view.landlord && view.last.player !== view.landlord;
    if (ally && (view.counts[view.last.player] <= 2 || view.last.combo.high >= 12 || view.counts[view.landlord] > 3)) return [];
    const danger = view.counts.some((n, i) => i !== view.player && (i === view.landlord || view.player === view.landlord) && n <= 2);
    if (difficulty === 0) {
      if (view.last) return legal[0].cards;
      return legal.slice().sort((a, b) => (b.n - a.n) * 3 + a.high - b.high)[0].cards;
    }
    const scored = legal.map((m) => {
      const left = view.hand.filter((c) => !m.cards.includes(c));
      let value = residue(left) * 3 + m.high * 0.1 + (m.type === "bomb" || m.type === "rocket" ? 6 : 0);
      const orig = groups(view.hand);
      for (const [r, cs] of orig) {
        const used = m.cards.filter((id) => rank(id) === r).length;
        if (used && used < cs.length) value += cs.length === 4 ? 4 : cs.length === 3 ? 1.5 : 0.7;
      }
      if (danger && view.last) value -= m.high * 0.5;
      if (danger && !view.last && m.n > Math.min(...view.counts.filter((_, i) => i !== view.player))) value -= 2;
      return { m, left, value };
    }).sort((a, b) => a.value - b.value);
    if (difficulty === 2) {
      for (const c of scored.slice(0, 8)) {
        const next = moves(c.left);
        const best = next.reduce((v, m) => Math.min(v, residue(c.left.filter((x) => !m.cards.includes(x)))), 20);
        c.value += best * 1.5;
      }
      scored.sort((a, b) => a.value - b.value);
    }
    return scored[0].m.cards;
  }
  Object.assign(E,{classify,beats,moves,strength,newDD,bid,doubleDD,factor,play,ddView,aiMove});
})(window.Parlor);
