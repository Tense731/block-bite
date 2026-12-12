# BlockBite — Blockchain Food Ordering Platform

> A decentralized food ordering platform powered by smart contracts. Pay with crypto on Sepolia, BSC, or Base — funds held in on-chain escrow until delivery.

**BlockBite** is a Final Year Project in Blockchain & Smart Contract Technology. It eliminates middlemen in food delivery by using Ethereum smart contracts for secure, verifiable payments with automatic refunds on cancellation.

![Solidity](https://img.shields.io/badge/Solidity-363636?logo=solidity&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) ![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black) ![Hardhat](https://img.shields.io/badge/Hardhat-FFF100) ![Netlify](https://img.shields.io/badge/Netlify-00C7B7?logo=netlify&logoColor=white)

## Live demo

[Launch BlockBite](https://block-bite.netlify.app/)

Academic final-year project exploring blockchain-based food ordering, smart contract escrow and multi-chain checkout. Use testnet funds for experimentation; live contract deployments and security have not been independently verified.

---

## Table of Contents

- [Live demo](#live-demo)
- [Features](#features)
- [Architecture Diagram](#architecture-diagram)
- [Flowchart Diagram](#flowchart-diagram)
- [Activity Diagram](#activity-diagram)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Smart Contracts](#smart-contracts)
- [Supported Networks](#supported-networks)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [Frontend Pages](#frontend-pages)
- [JavaScript Modules](#javascript-modules)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [User Flow](#user-flow)
- [Order Lifecycle](#order-lifecycle)
- [Security Considerations](#security-considerations)

---

## Features

- **Blockchain Escrow Payments** — Funds are held in a smart contract until the restaurant confirms delivery
- **Multi-Chain Support** — Pay with native ETH on Sepolia/Base or USDT (BEP-20) on BSC
- **Wallet Authentication** — Connect MetaMask for login; no passwords to steal
- **Firebase Backend** — User accounts, order history, and real-time data via Firestore
- **Admin Dashboard** — Restaurant management interface for accepting, delivering, or cancelling orders
- **Crypto Receipts** — Every order includes an on-chain transaction hash as proof
- **hCaptcha Protection** — Bot protection on registration
- **Progressive Web App** — Service worker for offline capabilities
- **Responsive Design** — Works on desktop and mobile

---

## Architecture Diagram

```mermaid
graph TB
    subgraph Client["🌐 Client (Browser)"]
        UI[HTML / CSS Pages]
        APP[JavaScript Modules]
        MM[MetaMask Wallet]
    end

    subgraph Frontend["Frontend Layer"]
        UI -->|renders| APP
        MM -->|window.ethereum| APP
        APP -->|ethers.js calls| MM
    end

    subgraph Firebase["🔥 Firebase (GCP)"]
        Auth[Firebase Auth]
        FS[Firestore Database]
        Storage[Firebase Storage]
    end

    subgraph Blockchain["⛓️ Blockchain Networks"]
        subgraph Sepolia["Sepolia (Testnet)"]
            FO1[FoodOrder.sol]
        end
        subgraph Base["Base (L2 Mainnet)"]
            FO2[FoodOrder.sol]
        end
        subgraph BSC["BSC (Mainnet)"]
            FOT[FoodOrderToken.sol]
            USDT[USDT BEP-20]
        end
    end

    APP -->|read/write| FS
    APP -->|login/register| Auth
    APP -->|receipts upload| Storage
    APP -->|placeOrder / confirm / deliver / cancel| FO1
    APP -->|placeOrder / confirm / deliver / cancel| FO2
    FOT -->|approve + transferFrom| USDT

    style Client fill:#e1f5fe
    style Firebase fill:#fff3e0
    style Blockchain fill:#f3e5f5
```

---

## Flowchart Diagram

```mermaid
flowchart TD
    Start([User Opens App]) --> Home[View Homepage]
    Home --> Browse[Browse Menu]
    Browse --> Search{Search / Filter?}
    Search -->|Yes| Filtered[Filtered Results]
    Search -->|No| AllMeals[All Meals Displayed]
    Filtered --> AddToCart
    AllMeals --> AddToCart{Add to Cart?}
    AddToCart -->|Yes| Cart[Cart Updated]
    AddToCart -->|No| Browse
    Cart --> Continue{Continue Shopping?}
    Continue -->|Yes| Browse
    Continue -->|No| Checkout[Proceed to Checkout]

    Checkout --> AuthCheck{Logged In?}
    AuthCheck -->|No| Login[Login / Register]
    Login -->|hCaptcha verify| RegComplete[Registration Complete]
    RegComplete --> Checkout
    AuthCheck -->|Yes| SelectNet[Select Network]

    SelectNet --> NetChoice{Network?}
    NetChoice -->|Sepolia / Base| Native[Native ETH Payment]
    NetChoice -->|BSC| Token[USDT Token Payment]

    Native --> ConnectMM[Connect MetaMask]
    Token --> ConnectMM
    ConnectMM --> SwitchChain{Correct Chain?}
    SwitchChain -->|No| Switch[Switch / Add Chain]
    Switch --> ConnectMM
    SwitchChain -->|Yes| Approve{Token Mode?}

    Approve -->|Yes| TokenApprove[token.approve]
    Approve -->|No| PlaceOrder
    TokenApprove --> PlaceOrder[contract.placeOrder]

    PlaceOrder --> TxConfirm{Transaction Confirmed?}
    TxConfirm -->|No| TxFailed[Transaction Failed]
    TxConfirm -->|Yes| TxSuccess[Transaction Success]

    TxFailed --> Retry[Retry Payment]
    Retry --> ConnectMM
    TxSuccess --> SaveOrder[Save Order to Firestore]
    SaveOrder --> OrderPending[Order Status: Pending]
    OrderPending --> ViewOrders([View Orders Page])

    style Start fill:#c8e6c9
    style ViewOrders fill:#bbdefb
    style TxFailed fill:#ffcdd2
    style TxSuccess fill:#c8e6c9
```

---

## Activity Diagram

```mermaid
stateDiagram-v2
    [*] --> CustomerPlacesOrder: placeOrder(orderRef) + send ETH/tokens
    CustomerPlacesOrder --> Pending: Funds held in escrow

    Pending --> Confirmed: confirmOrder(orderId) — by Owner
    Pending --> Cancelled: cancelOrder(orderId) — by Customer or Owner

    Confirmed --> Delivered: markDelivered(orderId) — by Owner
    Confirmed --> Cancelled: cancelOrder(orderId) — by Customer or Owner

    Cancelled --> Refunded: auto refund to Customer
    Refunded --> [*]

    Delivered --> FundsReleased: escrow transfers to Owner
    FundsReleased --> [*]

    note right of Pending
        Order is stored in Firestore
        with status = "pending"
        Awaiting restaurant action
    end note

    note right of Confirmed
        Restaurant has accepted
        the order and is preparing it
    end note

    note right of Delivered
        Funds are automatically
        released to the owner wallet
    end note

    note right of Cancelled
        Full refund is sent back
        to the customer automatically
    end note

    state CustomerActions {
        [*] --> BrowseMenu
        BrowseMenu --> AddToCart
        AddToCart --> Checkout
        Checkout --> PayOnChain
        PayOnChain --> TrackOrder
        TrackOrder --> ViewReceipt
    }

    state OwnerActions {
        [*] --> ViewPendingOrders
        ViewPendingOrders --> AcceptOrder
        AcceptOrder --> PrepareFood
        PrepareFood --> MarkDelivered
        MarkDelivered --> ReceiveFunds
    }
```

---

## Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| **Smart Contracts** | Solidity 0.8.24, OpenZeppelin 5.0.2 |
| **Contract Framework** | Hardhat 2.22.10, Hardhat Toolbox 5.0.0 |
| **Frontend** | Vanilla HTML/CSS/JavaScript |
| **Web3 Library** | Ethers.js v6.13.4 |
| **Backend** | Firebase (Auth, Firestore, Storage) v10.12.2 |
| **Wallet** | MetaMask (window.ethereum provider) |
| **Icons** | Lucide Icons (UMD) |
| **Bot Protection** | hCaptcha |
| **PWA** | Service Worker (sw.js) |

---

## Project Structure

```
BlockBite/
├── contracts/                   # Solidity smart contracts
│   ├── FoodOrder.sol            # Native currency (ETH) escrow contract
│   └── FoodOrderToken.sol       # ERC-20/BEP-20 token escrow contract
├── scripts/                     # Hardhat deployment scripts
│   ├── check-config.js          # Validates environment configuration
│   ├── deploy-foodorder.js      # Deploys FoodOrder (native mode)
│   └── deploy-foodorder-token.js # Deploys FoodOrderToken (token mode)
├── js/                          # Frontend JavaScript modules
│   ├── admin.js                 # Admin dashboard logic
│   ├── app.js                   # Global app initialization
│   ├── auth.js                  # Firebase authentication
│   ├── captcha.js               # hCaptcha integration
│   ├── cart.js                  # Shopping cart management
│   ├── checkout.js              # Checkout & payment flow
│   ├── data.js                  # Menu data & meal definitions
│   ├── db.js                    # Firestore database operations
│   ├── firebase-config.js       # Firebase SDK initialization
│   ├── home.js                  # Homepage stats & rendering
│   ├── menu.js                  # Menu page rendering & filtering
│   ├── networks.js              # Network registry & chain config
│   ├── notifications.js         # Toast & alert notifications
│   ├── orders.js                # Order history & tracking
│   ├── pricing.js               # Price calculation utilities
│   ├── profile.js               # User profile management
│   ├── receipt.js               # Receipt generation & display
│   └── web3.js                  # Web3/contract interaction layer
├── css/
│   └── style.css                # All styles (design system)
├── assets/                      # Static assets (images, OG images)
├── Frontend Pages
│   ├── index.html               # Homepage (hero, categories, features)
│   ├── menu.html                # Browse & filter meals
│   ├── cart.html                # Shopping cart
│   ├── checkout.html            # Payment & wallet connection
│   ├── orders.html              # Order history & tracking
│   ├── login.html               # Email/password login
│   ├── register.html            # User registration + wallet link
│   ├── admin.html               # Restaurant admin dashboard
│   ├── profile.html             # User profile settings
│   └── receipt.html             # Order receipt with tx hash
├── hardhat.config.js            # Hardhat configuration (networks, Etherscan)
├── package.json                 # Node.js dependencies & scripts
├── .env.example                 # Environment variable template
├── .gitignore                   # Git ignore rules
├── sw.js                        # Service worker for PWA
└── README.md                    # This file
```

---

## Smart Contracts

### FoodOrder (`contracts/FoodOrder.sol`)

Native currency escrow contract for Sepolia and Base networks.

**Key Functions:**

| Function | Caller | Description |
|----------|--------|-------------|
| `placeOrder(orderRef)` | Customer | Sends ETH into escrow, creates order |
| `confirmOrder(orderId)` | Owner | Restaurant accepts the order |
| `markDelivered(orderId)` | Owner | Releases escrowed ETH to owner |
| `cancelOrder(orderId)` | Customer or Owner | Cancels and refunds to customer |
| `getOrder(orderId)` | Anyone | Returns order details (view) |
| `getCustomerOrders(address)` | Anyone | Returns order IDs for a customer |
| `escrowBalance()` | Anyone | Returns total ETH held in contract |

**Order States:** `Pending` → `Confirmed` → `Delivered` (or `Cancelled` at any point before delivery)

### FoodOrderToken (`contracts/FoodOrderToken.sol`)

ERC-20/BEP-20 token escrow contract for BSC (USDT).

Differences from `FoodOrder`:
- Accepts a token address in the constructor (e.g., USDT BEP-20)
- `placeOrder(orderRef, amount)` requires prior `token.approve()` call
- Uses OpenZeppelin's `SafeERC20` for safe token transfers
- All transfers use `safeTransfer` / `safeTransferFrom`

---

## Supported Networks

| Network | Chain ID | Payment Mode | Token | Contract |
|---------|----------|-------------|-------|----------|
| **Sepolia** | 11155111 | Native ETH | — | `FoodOrder.sol` |
| **Base** | 8453 | Native ETH | — | `FoodOrder.sol` |
| **BSC** | 56 | ERC-20 Token | USDT (BEP-20) `0x55d398326f99059fF775485246999027B3197955` | `FoodOrderToken.sol` |

Network configuration is managed in `js/networks.js`, which maps each chain to:
- RPC URL and chain ID
- Deployed contract address and ABI
- Payment mode (`native` or `erc20`)
- Token address and ABI (for ERC-20 mode)
- Block explorer URLs

---

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- MetaMask browser extension
- A Firebase project (for auth & Firestore)
- An hCaptcha account (for bot protection)

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your private key, RPC URLs, and API keys

# 3. Configure Firebase
# Edit js/firebase-config.js with your Firebase project credentials

# 4. Configure networks
# Edit js/networks.js with deployed contract addresses after deployment

# 5. Compile contracts
npm run compile

# 6. Run tests
npm run test

# 7. Deploy to a network
npm run deploy:sepolia   # or deploy:base, deploy:bsc

# 8. Update js/networks.js with the deployed contract address

# 9. Serve the frontend (any static file server)
# Example with npx:
npx serve .
```

---

## Deployment

### Deploy FoodOrder (Native ETH — Sepolia or Base)

```bash
npm run deploy:sepolia
npm run deploy:base
```

### Deploy FoodOrderToken (USDT on BSC)

```bash
npm run deploy:bsc
```

### Verify Contracts on Block Explorers

```bash
npm run verify:sepolia <CONTRACT_ADDRESS>
npm run verify:base <CONTRACT_ADDRESS> <TOKEN_ADDRESS>
npm run verify:bsc <CONTRACT_ADDRESS> <TOKEN_ADDRESS>
```

### Post-Deployment

After deploying, update `js/networks.js` with the new contract address for the corresponding network.

---

## Frontend Pages

| Page | Description |
|------|-------------|
| `index.html` | Homepage — hero section, categories, popular meals, stats, features, testimonials, CTA |
| `menu.html` | Full menu with category filtering, search, and add-to-cart |
| `cart.html` | Shopping cart with item management and proceed to checkout |
| `checkout.html` | Connect wallet, review order, select network, pay via smart contract |
| `orders.html` | Order history with status tracking and on-chain transaction links |
| `login.html` | Email/password login via Firebase Auth |
| `register.html` | Registration with email/password, wallet linking, and hCaptcha |
| `admin.html` | Restaurant dashboard — manage orders (confirm, deliver, cancel) with Web3 actions |
| `profile.html` | User profile — view account info, linked wallet, order statistics |
| `receipt.html` | Order receipt — displays order details, blockchain tx hash, and downloadable proof |

---

## JavaScript Modules

| Module | Responsibility |
|--------|---------------|
| `web3.js` | MetaMask connection, chain switching, contract interaction (place, confirm, deliver, cancel), balance queries |
| `db.js` | Firestore CRUD operations for users, orders, menu items |
| `auth.js` | Firebase authentication (login, register, logout, wallet linking) |
| `networks.js` | Network registry — chain configs, contract addresses, payment modes, explorer URLs |
| `pricing.js` | Price calculations, conversion between human-readable and raw token units |
| `cart.js` | Cart state management (localStorage), add/remove items, totals |
| `checkout.js` | Checkout flow — network selection, wallet connect, payment execution, order creation |
| `admin.js` | Admin order management — accept, deliver, cancel with on-chain transactions |
| `orders.js` | Order fetching, rendering, status tracking, explorer link generation |
| `notifications.js` | Toast notification system for user feedback |
| `captcha.js` | hCaptcha widget rendering and token verification |
| `data.js` | Static menu data — meal definitions, categories, pricing |
| `app.js` | Global initialization — nav rendering, auth state, cart badge, Lucide icons |
| `home.js` | Homepage stats (orders delivered, on-chain tx count), category/popular meal rendering |
| `menu.js` | Menu page — rendering grid, filtering by category, search |
| `profile.js` | Profile page — user data display, wallet info, avatar upload |
| `receipt.js` | Receipt page — order details, tx hash display, download/generate receipt |
| `firebase-config.js` | Firebase SDK initialization with project credentials |

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PRIVATE_KEY` | Yes | Deployer wallet private key (funded with gas on target networks) |
| `SEPOLIA_RPC_URL` | No | Sepolia RPC endpoint (defaults to public RPC) |
| `BSC_RPC_URL` | No | BSC RPC endpoint (defaults to public RPC) |
| `BASE_RPC_URL` | No | Base RPC endpoint (defaults to public RPC) |
| `ETHERSCAN_API_KEY` | No | Etherscan API key for contract verification |
| `BSCSCAN_API_KEY` | No | BscScan API key for contract verification |
| `BASESCAN_API_KEY` | No | BaseScan API key for contract verification |
| `HCAPTCHA_SITE_KEY` | No | hCaptcha site key for bot protection |

**Warning:** Never commit the `.env` file. It is listed in `.gitignore`.

---

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run compile` | Compile Solidity contracts with Hardhat |
| `npm run test` | Run Hardhat test suite |
| `npm run check` | Validate environment configuration |
| `npm run deploy:sepolia` | Deploy FoodOrder to Sepolia testnet |
| `npm run deploy:base` | Deploy FoodOrder to Base mainnet |
| `npm run deploy:bsc` | Deploy FoodOrderToken to BSC mainnet |
| `npm run verify:sepolia` | Verify contract on Etherscan (Sepolia) |
| `npm run verify:base` | Verify contract on BaseScan |
| `npm run verify:bsc` | Verify contract on BscScan |

---

## User Flow

See the [Flowchart Diagram](#flowchart-diagram) above for the complete visual flow. The key steps are:

1. **Browse** — Visit homepage or menu, filter by category
2. **Add to Cart** — Select meals, manage quantities
3. **Login/Register** — Email + password with hCaptcha; link MetaMask wallet
4. **Checkout** — Select network, connect MetaMask, approve tokens if on BSC
5. **Pay On-Chain** — `placeOrder()` sends funds to escrow contract
6. **Track** — Monitor order status on the Orders page
7. **Receipt** — View on-chain transaction hash as proof of payment

---

## Order Lifecycle

See the [Activity Diagram](#activity-diagram) above for the complete visual state machine. The order progresses through:

```
Pending ──(confirmOrder)──► Confirmed ──(markDelivered)──► Delivered ──► Funds to Owner
   │                              │
   └──────(cancelOrder)───────────┘──► Cancelled ──► Refund to Customer
```

---

## Security Considerations

- **Escrow Protection** — Funds are held in the smart contract, not by a centralized party. Neither the customer nor the restaurant can unilaterally take the funds without following the protocol.
- **Automatic Refunds** — Cancellation triggers an immediate refund to the customer's wallet via `call` (native) or `safeTransfer` (ERC-20).
- **Access Control** — Only the contract owner (restaurant) can confirm and deliver orders. Both parties can cancel.
- **Reentrancy Guards** — Status checks (`require(o.status == ...)`) prevent double-spend and state manipulation.
- **No Private Keys in Frontend** — All blockchain interactions require the user's MetaMask wallet; no keys are stored or transmitted.
- **Environment Secrets** — Deployer private keys and API keys are managed via `.env` and never committed to version control.
- **hCaptcha** — Registration is protected against automated bot sign-ups.

---

## License

MIT — Built as a Final Year Project in Blockchain & Smart Contract Technology (2026).

## Developer

**Abon Bamise (Tense)** — [GitHub profile](https://github.com/Tense731)
