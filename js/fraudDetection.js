/* =========================================
   Isolation Forest — anomaly detection for
   fake / suspicious payment attempts.

   Trains an ensemble of random trees on real
   Firestore orders (falling back to synthetic
   data when Firestore is unavailable).

   All pure JS — zero dependencies.
   ========================================= */

const FraudDetection = {
  forest: null,
  trained: false,
  trainingSource: 'synthetic',
  trainingCount: 0,
  anomalyThreshold: 0.57,

  // ---------- Shared phone scoring (0 = real, 1 = fake) ----------
  _phoneScore(phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 0) return 1;

    let local = digits;
    if (local.startsWith('234')) local = local.slice(3);
    if (local.startsWith('0')) local = local.slice(1);

    if (local.length < 7) return 1;
    if (local.length > 11) return 1;

    if (new Set(local).size === 1) return 1;

    // If a single digit makes up >60% of the number, it's suspicious
    const digitCounts = {};
    for (const d of local) digitCounts[d] = (digitCounts[d] || 0) + 1;
    const maxFreq = Math.max(...Object.values(digitCounts));
    const maxRatio = maxFreq / local.length;
    if (maxRatio > 0.6) return 0.9;

    const uniqueRatio = new Set(local).size / local.length;
    if (uniqueRatio < 0.3) return 0.9;

    let seqCount = 0;
    for (let i = 1; i < local.length; i++) {
      const diff = Math.abs(parseInt(local[i]) - parseInt(local[i - 1]));
      if (diff === 1) seqCount++;
    }
    if (seqCount > local.length * 0.6) return 0.7;

    return 0;
  },

  // ---------- Shared address scoring (0 = detailed real, 1 = vague/fake) ----------
  _addressScore(addr) {
    const t = addr.trim();
    if (t.length === 0) return 1;
    if (t.length < 8) return 1;

    const hasNumber = /\d/.test(t);
    const hasStreetKeyword = /(road|street|rd|st|avenue|ave|lane|ln|drive|dr|close|crescent|cres|estate|est|village|town|city|state|island|lagos|abuja|ibadan|kano|enugu|portharcourt|phase|block|flat|suite|area|junction|bus.stop|opposite|behind|beside)/i.test(t);

    if (!hasNumber && !hasStreetKeyword) return 0.8;
    if (!hasNumber && t.length < 20) return 0.6;
    if (!hasStreetKeyword && t.length < 15) return 0.5;

    return 0;
  },

  // ---------- Shared name scoring (0 = real, 1 = fake) ----------
  _nameScore(name) {
    const words = name.split(/\s+/).filter(Boolean);
    const n = words.length;
    if (n === 0) return 1;
    if (n === 1) return 0.7;
    if (n === 2) return 0;
    if (n === 3) return 0.3;
    return 0.6;
  },

  // ---------- Feature extraction (customer-facing) ----------
  _features(order) {
    const {
      total = 0,
      items = [],
      isNewUser = false,
      hasReferral = false,
      delivery = {},
      walletConnected = true
    } = order;

    const nItems = items.length;
    const uniqueItems = new Set(items.map(i => i.id)).size;
    const maxQty = items.length > 0 ? Math.max(...items.map(i => i.qty || 1)) : 0;
    const phone = (delivery.phone || '').trim();
    const notes = (delivery.notes || '').trim();
    const addr = (delivery.address || '').trim();
    const name = (delivery.name || '').trim();

    return [
      Math.log10((total / 1000) + 1) * 2,
      this._nameScore(name),
      nItems > 0 ? uniqueItems / nItems : 1,
      isNewUser ? 1 : 0,
      hasReferral ? 0 : 1,
      Math.min(maxQty, 10) / 10,
      this._phoneScore(phone),
      walletConnected ? 0 : 1,
      notes.length > 0 ? 0 : 1,
      this._addressScore(addr)
    ];
  },

  // ---------- Convert a Firestore order doc into a feature vector ----------
  _fromOrderDoc(doc) {
    const total = doc.total || 0;
    const items = doc.items || [];
    const nItems = items.length;
    const uniqueItems = new Set(items.map(i => i.id)).size;
    const maxQty = items.length > 0 ? Math.max(...items.map(i => i.qty || 1)) : 0;
    const phone = ((doc.delivery && doc.delivery.phone) || '').trim();
    const hasReferral = !!(doc.referralCode || doc.referralReferrerUid);
    const wallet = doc.wallet || '';
    const name = ((doc.delivery && doc.delivery.name) || '').trim();
    const addr = ((doc.delivery && doc.delivery.address) || '').trim();
    const notes = ((doc.delivery && doc.delivery.notes) || '').trim();

    return [
      Math.log10((total / 1000) + 1) * 2,
      this._nameScore(name),
      nItems > 0 ? uniqueItems / nItems : 1,
      0,
      hasReferral ? 0 : 1,
      Math.min(maxQty, 10) / 10,
      this._phoneScore(phone),
      wallet ? 0 : 1,
      notes.length > 0 ? 0 : 1,
      this._addressScore(addr)
    ];
  },

  // ---------- Fetch real orders from Firestore ----------
  async _fetchRealOrders() {
    if (typeof DB === 'undefined' || !DB.Orders) return null;
    try {
      const orders = await DB.Orders.getAll();
      if (!orders || orders.length < 10) return null;
      return orders.map(d => this._fromOrderDoc(d));
    } catch (err) {
      console.warn('[FraudDetection] Failed to fetch Firestore orders:', err);
      return null;
    }
  },

  // ---------- Generate realistic synthetic data for training ----------
  _genRealName() {
    const first = ['Abon', 'John', 'Mary', 'Grace', 'David', 'Sarah', 'Michael', 'Peace', 'Victor', 'Esther', 'Samuel', 'Ruth', 'Daniel', 'Faith', 'Peter', 'Joy', 'Emeka', 'Funke', 'Chidi', 'Ngozi', 'Tunde', 'Bola', 'Kelechi', 'Adaeze', 'Olusegun', 'Chinwe'];
    const last = ['Bamise', 'Smith', 'Johnson', 'Williams', 'Okonkwo', 'Okafor', 'Nwachukwu', 'Adekunle', 'Ogunlesi', 'Abubakar', 'Mohammed', 'Eze', 'Ibrahim', 'Okafor', 'Bello', 'Yusuf'];
    return `${first[Math.floor(Math.random() * first.length)]} ${last[Math.floor(Math.random() * last.length)]}`;
  },
  _genFakeName() {
    const opts = ['Abon', 'John', 'Mary', 'Test', 'User', 'Customer', 'Guest', 'Xyz', 'Name', 'Hello', '', 'A', 'B', 'Abc Def Ghi Jkl', 'Mr Man', 'Dr Who'];
    return opts[Math.floor(Math.random() * opts.length)];
  },
  _genRealPhone() {
    const prefixes = ['070', '080', '081', '090', '091'];
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    let rest = '';
    for (let i = 0; i < 8; i++) rest += Math.floor(Math.random() * 10);
    return p + rest;
  },
  _genFakePhone() {
    const d = Math.floor(Math.random() * 10);
    return String(d).repeat(Math.floor(Math.random() * 4) + 6);
  },
  _genRealAddr() {
    const streets = ['Main Road', 'Airport Road', 'Ring Road', 'Ikeja Along', 'Victoria Island', 'GRA Phase 2', 'Agbani Road', 'Estate Close', 'Township Drive', 'Market Street', 'New Haven', 'Independence Avenue', 'Trans-Woji', 'Ada George', 'Elekahia'];
    const areas = ['Port Harcourt', 'Lagos', 'Abuja', 'Ibadan', 'Enugu', 'Kano', 'Benin City', 'Aba'];
    const num = Math.floor(Math.random() * 200) + 1;
    return `${num}, ${streets[Math.floor(Math.random() * streets.length)]}, ${areas[Math.floor(Math.random() * areas.length)]}`;
  },
  _genFakeAddr() {
    const opts = ['Lagos', 'Abuja', 'Nigeria', 'Unknown', 'Somewhere', '12345', '', 'City', 'Down there', 'Behind', 'Next to'];
    return opts[Math.floor(Math.random() * opts.length)];
  },

  // ---------- Synthesise plausible "normal" orders ----------
  _generateNormalData(count = 400) {
    const data = [];
    const rng = () => Math.random();

    // Normal orders: small totals, good delivery info, established user
    for (let i = 0; i < count; i++) {
      const nItems = Math.floor(rng() * 4) + 1;
      const items = [];
      for (let j = 0; j < nItems; j++) {
        items.push({ id: j, qty: Math.floor(rng() * 2) + 1 });
      }
      const total = 2000 + rng() * 28000;
      const name = rng() < 0.9 ? this._genRealName() : this._genFakeName();
      const phone = this._genRealPhone();
      const addr = this._genRealAddr();
      data.push([
        Math.log10((total / 1000) + 1) * 2,
        this._nameScore(name),
        nItems > 0 ? new Set(items.map(i => i.id)).size / nItems : 1,
        rng() < 0.08 ? 1 : 0,
        rng() < 0.15 ? 0 : 1,
        Math.min(Math.max(...items.map(i => i.qty)), 10) / 10,
        this._phoneScore(phone),
        0,
        rng() < 0.85 ? 0 : 1,
        this._addressScore(addr)
      ]);
    }

    // Anomalous orders: high total, bad info, new user, etc.
    for (let i = 0; i < Math.floor(count * 0.35); i++) {
      const nItems = Math.floor(rng() * 8) + 1;
      const items = [];
      for (let j = 0; j < nItems; j++) {
        items.push({ id: j, qty: Math.floor(rng() * 6) + 1 });
      }
      const total = 80000 + rng() * 920000;
      const name = rng() < 0.7 ? this._genFakeName() : this._genRealName();
      const phone = rng() < 0.6 ? this._genFakePhone() : this._genRealPhone();
      const addr = rng() < 0.6 ? this._genFakeAddr() : this._genRealAddr();
      data.push([
        Math.log10((total / 1000) + 1) * 2,
        this._nameScore(name),
        nItems > 0 ? new Set(items.map(i => i.id)).size / nItems : 1,
        rng() < 0.5 ? 1 : 0,
        rng() < 0.1 ? 0 : 1,
        Math.min(Math.max(...items.map(i => i.qty)), 10) / 10,
        this._phoneScore(phone),
        rng() < 0.5 ? 1 : 0,
        rng() < 0.3 ? 0 : 1,
        this._addressScore(addr)
      ]);
    }
    return data;
  },

  // ---------- H(n) = ln(n) + Euler-Mascheroni ----------
  _H(n) {
    return Math.log(n) + 0.5772156649;
  },

  // ---------- c(n) = average BST path length ----------
  _c(n) {
    if (n <= 1) return 0;
    return 2 * this._H(n - 1) - 2 * (n - 1) / n;
  },

  // ---------- Build one isolation tree ----------
  _iTree(data, depth, maxDepth) {
    const node = { size: data.length };
    if (depth >= maxDepth || data.length <= 1) {
      node.isLeaf = true;
      return node;
    }
    const nAttrs = data[0].length;
    node.splitAttr = Math.floor(Math.random() * nAttrs);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const row of data) {
      const v = row[node.splitAttr];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    if (minVal === maxVal) {
      node.isLeaf = true;
      return node;
    }
    node.splitValue = minVal + Math.random() * (maxVal - minVal);
    const left = [];
    const right = [];
    for (const row of data) {
      if (row[node.splitAttr] < node.splitValue) left.push(row);
      else right.push(row);
    }
    node.left = this._iTree(left, depth + 1, maxDepth);
    node.right = this._iTree(right, depth + 1, maxDepth);
    return node;
  },

  // ---------- Path length for a single sample through one tree ----------
  _pathLength(sample, node, depth) {
    if (node.isLeaf) {
      return depth + this._c(node.size);
    }
    if (sample[node.splitAttr] < node.splitValue) {
      return this._pathLength(sample, node.left, depth + 1);
    }
    return this._pathLength(sample, node.right, depth + 1);
  },

  // ---------- Train the forest (prefers real Firestore data) ----------
  async train({ nTrees = 100, sampleSize = 128 } = {}) {
    let data = await this._fetchRealOrders();
    if (data) {
      this.trainingSource = 'firestore (' + data.length + ' orders)';
      this.trainingCount = data.length;
      console.log('[FraudDetection] Training on', data.length, 'real Firestore orders');
    } else {
      data = this._generateNormalData();
      this.trainingSource = 'synthetic (' + data.length + ' rows)';
      this.trainingCount = data.length;
      console.log('[FraudDetection] Training on', data.length, 'synthetic rows');
    }
    const maxDepth = Math.ceil(Math.log2(sampleSize));
    this.forest = [];
    for (let i = 0; i < nTrees; i++) {
      const subset = [];
      for (let j = 0; j < sampleSize; j++) {
        subset.push(data[Math.floor(Math.random() * data.length)]);
      }
      this.forest.push(this._iTree(subset, 0, maxDepth));
    }
    this._cNorm = this._c(sampleSize);
    this.trained = true;
    return this;
  },

  // ---------- Score a single order (0 = normal, 1 = definitely anomalous) ----------
  async score(order) {
    if (!this.trained) await this.train();
    const features = this._features(order);
    let avgDepth = 0;
    for (const tree of this.forest) {
      avgDepth += this._pathLength(features, tree, 0);
    }
    avgDepth /= this.forest.length;
    return Math.pow(2, -avgDepth / this._cNorm);
  },

  // ---------- Hard rules: catch extreme red flags the forest might miss ----------
  _hardRules(order) {
    const {
      total = 0,
      items = [],
      isNewUser = false,
      delivery = {},
      walletConnected = true
    } = order;

    const maxQty = items.length > 0 ? Math.max(...items.map(i => i.qty || 1)) : 0;
    const phone = (delivery.phone || '').trim();
    const digits = phone.replace(/\D/g, '');
    const notes = (delivery.notes || '').trim();
    const addr = (delivery.address || '').trim();
    const nItems = items.length;
    const name = (delivery.name || '').trim();

    // Rule 1: Single name only — missing surname
    const nameWords = name.split(/\s+/).filter(Boolean).length;
    if (nameWords === 1) return true;
    if (nameWords === 0) return true;

    // Rule 3: Bulk ordering — 5+ of any single item
    if (maxQty >= 5) return true;

    // Rule 4: High total with missing delivery details
    if (total >= 100000 && (notes.length === 0 || addr.length < 10)) return true;

    // Rule 5: Very high total regardless of details
    if (total >= 500000) return true;

    // Rule 6: Fake-looking phone (repetitive, too short, all same digit)
    const phoneScore = this._phoneScore(phone);
    if (phoneScore >= 0.9) return true;
    if (total >= 20000 && phoneScore >= 0.7) return true;

    // Rule 7: Vague/bad address with moderate order
    const addrScore = this._addressScore(addr);
    if (total >= 30000 && addrScore >= 0.6) return true;

    // Rule 8: Many different items AND new user
    if (isNewUser && nItems >= 5 && total >= 50000) return true;

    // Rule 7: No wallet + high total
    if (!walletConnected && total >= 100000) return true;

    return false;
  },

  // ---------- Convenience: run full check ----------
  async check(order) {
    const score = await this.score(order);
    const hardFlagged = this._hardRules(order);
    return {
      score,
      flagged: score >= this.anomalyThreshold || hardFlagged,
      hardFlagged,
      threshold: this.anomalyThreshold
    };
  }
};
