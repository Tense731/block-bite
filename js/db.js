/* =========================================
   Firestore data services: Menu + Orders
   Falls back to local FOOD_ITEMS / localStorage when Firebase is offline.
   ========================================= */

const DB = {
  // ====================================================
  // MENU ITEMS
  // ====================================================
  Menu: {
    _cache: null,

    /** Get all menu items. Seeds Firestore on first run. */
    async getAll({ force = false } = {}) {
      // Fallback when Firebase isn't configured
      if (!FIREBASE_READY || !fbDb) return [...FOOD_ITEMS];

      if (this._cache && !force) return this._cache;

      try {
        const snap = await fbDb.collection('menu_items').get();
        if (snap.empty) {
          await this._seed();
          return this.getAll({ force: true });
        }
        this._cache = snap.docs.map(doc => ({ ...doc.data() }))
          .sort((a, b) => (a.id || 0) - (b.id || 0));
        return this._cache;
      } catch (err) {
        console.error('[DB.Menu] getAll failed:', err);
        return [...FOOD_ITEMS];
      }
    },

    /** Insert default FOOD_ITEMS into Firestore as initial dataset. */
    async _seed() {
      console.info('[DB.Menu] Seeding Firestore with default menu…');
      const batch = fbDb.batch();
      FOOD_ITEMS.forEach(item => {
        const ref = fbDb.collection('menu_items').doc(String(item.id));
        batch.set(ref, {
          ...item,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
      await batch.commit();
      this._cache = null;
    },

    async add(item) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const all = await this.getAll();
      const newId = Math.max(0, ...all.map(i => i.id)) + 1;
      const newItem = { ...item, id: newId, available: true };
      await fbDb.collection('menu_items').doc(String(newId)).set({
        ...newItem,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      this._cache = null;
      return newItem;
    },

    async update(id, updates) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      await fbDb.collection('menu_items').doc(String(id)).update({
        ...updates,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      this._cache = null;
    },

    async delete(id) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      await fbDb.collection('menu_items').doc(String(id)).delete();
      this._cache = null;
    },

    async toggleAvailable(id) {
      const items = await this.getAll();
      const item = items.find(i => i.id === id);
      if (!item) return;
      await this.update(id, { available: !item.available });
    }
  },

  // ====================================================
  // ORDERS
  // ====================================================
  Orders: {
    /** Create a new order. Requires logged-in user. */
    async create(orderData) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const user = Auth.currentUser;
      if (!user) throw new Error('You must be logged in to place an order');

      const order = {
        ...orderData,
        userId:    user.uid,
        userName:  user.name,
        userEmail: user.email,
        status:    orderData.status || 'confirmed',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      const ref = await fbDb.collection('orders').add(order);
      return { id: ref.id, ...order };
    },

    /** Get current user's orders, newest first. */
    async getMine() {
      if (!FIREBASE_READY || !fbDb || !Auth.currentUser) return [];
      try {
        // Avoid composite index requirement: filter by userId, sort client-side
        const snap = await fbDb.collection('orders')
          .where('userId', '==', Auth.currentUser.uid)
          .get();
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      } catch (err) {
        console.error('[DB.Orders] getMine failed:', err);
        return [];
      }
    },

    /** Get all orders (admin). */
    async getAll() {
      if (!FIREBASE_READY || !fbDb) return [];
      try {
        // Avoid composite index requirement: fetch all, sort client-side
        const snap = await fbDb.collection('orders').get();
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      } catch (err) {
        console.error('[DB.Orders] getAll failed:', err);
        return [];
      }
    },

    async updateStatus(orderId, status) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      await fbDb.collection('orders').doc(orderId).update({
        status,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    },

    /** Live subscribe to the current user's orders. Returns unsubscribe fn. */
    listenMine(onChange) {
      if (!FIREBASE_READY || !fbDb || !Auth.currentUser) return () => {};
      return fbDb.collection('orders')
        .where('userId', '==', Auth.currentUser.uid)
        .onSnapshot(snap => {
          const list = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
          onChange(list);
        }, err => console.error('[DB.Orders] listenMine:', err));
    },

    /** Live subscribe to a single order doc by id. */
    listenOne(orderId, onChange) {
      if (!FIREBASE_READY || !fbDb) return () => {};
      return fbDb.collection('orders').doc(orderId)
        .onSnapshot(doc => {
          if (doc.exists) onChange({ id: doc.id, ...doc.data() });
        }, err => console.error('[DB.Orders] listenOne:', err));
    },

    /** Live subscribe to ALL orders (admin). Returns unsubscribe fn. */
    listenAll(onChange) {
      if (!FIREBASE_READY || !fbDb) return () => {};
      return fbDb.collection('orders')
        .onSnapshot(snap => {
          const list = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
          snap.docChanges().forEach(change => {
            if (change.type === 'added') {
              const doc = { id: change.doc.id, ...change.doc.data() };
              onChange({ type: 'added', order: doc, all: list });
            }
          });
          onChange({ type: 'modified', order: null, all: list });
        }, err => console.error('[DB.Orders] listenAll:', err));
    },

    /** Delete an order and all its subcollections (messages). Admin only. */
    async delete(orderId) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const batch = fbDb.batch();
      // Delete messages subcollection
      const msgSnap = await fbDb.collection('orders').doc(orderId).collection('messages').get();
      msgSnap.forEach(d => batch.delete(d.ref));
      // Delete order doc
      batch.delete(fbDb.collection('orders').doc(orderId));
      await batch.commit();
    }
  },

  // ====================================================
  // USERS  (admin-only reads + role management)
  // ====================================================
  Users: {
    async getAll() {
      if (!FIREBASE_READY || !fbDb) return [];
      try {
        const snap = await fbDb.collection('users').get();
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      } catch (err) {
        console.error('[DB.Users] getAll failed:', err);
        return [];
      }
    },

    async updateRole(uid, role) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      if (role !== 'admin' && role !== 'customer') {
        throw new Error('Role must be "admin" or "customer"');
      }
      await fbDb.collection('users').doc(uid).update({
        role,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    },

    /** Update arbitrary fields on the current user's doc (photo URL, referral code, etc.). */
    async updateMine(updates) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      if (!Auth.currentUser) throw new Error('Not logged in');
      await fbDb.collection('users').doc(Auth.currentUser.uid).set({
        ...updates,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      Object.assign(Auth.currentUser, updates);
    },

    /** Look up a user by their referral code (used at checkout to credit the referrer). */
    async findByReferralCode(code) {
      if (!FIREBASE_READY || !fbDb || !code) return null;
      const snap = await fbDb.collection('users').where('referralCode', '==', code).limit(1).get();
      if (snap.empty) return null;
      const d = snap.docs[0];
      return { id: d.id, ...d.data() };
    },

    /** Delete a user document and all their subcollections (addresses, etc.). Admin only. */
    async delete(uid) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const batch = fbDb.batch();
      // Delete subcollections first
      const addrSnap = await fbDb.collection('users').doc(uid).collection('addresses').get();
      addrSnap.forEach(d => batch.delete(d.ref));
      // Delete user doc
      batch.delete(fbDb.collection('users').doc(uid));
      await batch.commit();
    }
  },

  // ====================================================
  // ADDRESSES  (subcollection of /users/{uid}/addresses)
  // ====================================================
  Addresses: {
    _col() {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      if (!Auth.currentUser) throw new Error('Not logged in');
      return fbDb.collection('users').doc(Auth.currentUser.uid).collection('addresses');
    },
    async getMine() {
      if (!FIREBASE_READY || !fbDb || !Auth.currentUser) return [];
      try {
        const snap = await this._col().get();
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
      } catch (err) {
        console.error('[DB.Addresses] getMine failed:', err);
        return [];
      }
    },
    async add(addr) {
      const ref = await this._col().add({
        ...addr,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      return { id: ref.id, ...addr };
    },
    async update(id, updates) {
      await this._col().doc(id).update(updates);
    },
    async delete(id) {
      await this._col().doc(id).delete();
    },
    /** Mark one address as default and unset the others — runs in a batch. */
    async setDefault(id) {
      const all = await this.getMine();
      const batch = fbDb.batch();
      all.forEach(a => {
        batch.update(this._col().doc(a.id), { isDefault: a.id === id });
      });
      await batch.commit();
    }
  },

  // ====================================================
  // ORDER MESSAGES  (subcollection of /orders/{orderId}/messages)
  // Lightweight chat between customer and admin per order.
  // ====================================================
  Messages: {
    _col(orderId) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      return fbDb.collection('orders').doc(orderId).collection('messages');
    },
    async send(orderId, body, role) {
      if (!Auth.currentUser) throw new Error('Not logged in');
      const text = (body || '').trim();
      if (!text) return;
      await this._col(orderId).add({
        text,
        senderId:   Auth.currentUser.uid,
        senderName: Auth.currentUser.name || Auth.currentUser.email,
        role:       role || (Auth.currentUser.role === 'admin' ? 'admin' : 'customer'),
        createdAt:  firebase.firestore.FieldValue.serverTimestamp()
      });
    },

    /** Auto-reply from the BlockBite Assistant. Stored under a synthetic 'bot' sender. */
    async sendBot(orderId, body) {
      const text = (body || '').trim();
      if (!text) return;
      await this._col(orderId).add({
        text,
        senderId:   'bot',
        senderName: 'BlockBite Assistant',
        role:       'bot',
        createdAt:  firebase.firestore.FieldValue.serverTimestamp()
      });
    },
    /** Subscribe to live message updates. Returns the unsubscribe function. */
    listen(orderId, onChange) {
      if (!FIREBASE_READY || !fbDb) return () => {};
      return this._col(orderId).orderBy('createdAt', 'asc')
        .onSnapshot(snap => {
          onChange(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, err => console.error('[DB.Messages] listen error:', err));
    }
  },

  // ====================================================
  // ANNOUNCEMENTS  (system-wide alerts: maintenance, promos, etc.)
  // ====================================================
  Announcements: {
    /** Get all active announcements, newest first. */
    async getAll() {
      if (!FIREBASE_READY || !fbDb) return [];
      try {
        const snap = await fbDb.collection('announcements')
          .where('active', '==', true)
          .get();
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      } catch (err) {
        console.error('[DB.Announcements] getAll failed:', err);
        return [];
      }
    },

    /** Create a new announcement. Admin only. */
    async create(data) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const doc = await fbDb.collection('announcements').add({
        title:     data.title || 'Announcement',
        message:   data.message || '',
        type:      data.type || 'info',   // maintenance | info | warning | promo
        active:    true,
        createdBy: Auth.currentUser?.uid || null,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      return { id: doc.id, ...data, active: true };
    },

    /** Toggle an announcement active/inactive. */
    async toggle(id) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      const ref = fbDb.collection('announcements').doc(id);
      const snap = await ref.get();
      if (!snap.exists) return;
      const current = snap.data().active !== false;
      await ref.update({ active: !current });
    },

    /** Permanently delete. */
    async delete(id) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      await fbDb.collection('announcements').doc(id).delete();
    }
  },

  // ====================================================
  // CONFIG  (single global doc — read everywhere, written from admin Settings)
  // Falls back to baked-in defaults so the app never hard-blocks if Firestore is offline.
  // ====================================================
  Config: {
    DEFAULTS: {
      DELIVERY_FEE:        500,                    // NGN
      NGN_PER_USD:         1500,                   // used by USDT pricing on BSC
      RESTAURANT_WHATSAPP: '',                     // e.g. "+2347000000000" — empty hides the float button
      RESTAURANT_NAME:     'BlockBite',
      REFERRAL_DISCOUNT:   500                     // NGN off when a referral code is applied
    },
    _cache:  null,
    _loadPromise: null,

    /** Resolve once the global config is loaded (or fall back to defaults). Safe to call repeatedly. */
    load() {
      if (this._loadPromise) return this._loadPromise;
      this._loadPromise = (async () => {
        const merged = { ...this.DEFAULTS };
        if (FIREBASE_READY && fbDb) {
          try {
            const doc = await fbDb.collection('config').doc('global').get();
            if (doc.exists) Object.assign(merged, doc.data());
          } catch (err) {
            console.warn('[DB.Config] load failed, using defaults:', err);
          }
        }
        this._cache = merged;
        return merged;
      })();
      return this._loadPromise;
    },

    /** Synchronous read. Returns the loaded value, the default, or the supplied fallback. */
    get(key, fallback) {
      if (this._cache && this._cache[key] !== undefined) return this._cache[key];
      if (this.DEFAULTS[key] !== undefined) return this.DEFAULTS[key];
      return fallback;
    },

    /** Persist updates (merges with the existing doc) and update the in-memory cache. */
    async set(updates) {
      if (!FIREBASE_READY || !fbDb) throw new Error('Firebase not configured');
      await fbDb.collection('config').doc('global').set({
        ...updates,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      // Refresh cache so subsequent get()s see new values immediately
      this._cache = { ...(this._cache || this.DEFAULTS), ...updates };
    }
  }
};

// Format a Firestore Timestamp (or Date / string) to "YYYY-MM-DD"
function formatOrderDate(ts) {
  if (!ts) return '';
  let d;
  if (ts.toDate) d = ts.toDate();
  else if (ts instanceof Date) d = ts;
  else d = new Date(ts);
  return d.toISOString().split('T')[0];
}
