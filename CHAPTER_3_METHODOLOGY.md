CHAPTER THREE
METHODOLOGY

3.1 Research Design

This study adopts a combined system development and experimental research design to design, implement, and evaluate a web-based food ordering system that integrates blockchain escrow smart contracts with an Isolation Forest-based fraud detection mechanism.

The system development component follows a structured methodology for building the complete platform, including the frontend user interface, backend services, blockchain smart contracts, and the fraud detection module. The experimental component involves training and evaluating the Isolation Forest model on historical and synthetic order data to assess its effectiveness in detecting anomalous transactions. The experimental design includes data collection and labeling, feature engineering, model training with hyperparameter tuning, and quantitative evaluation using precision, recall, F1-score, and AUC-ROC metrics. The Isolation Forest model is trained offline on historical order data supplemented with synthetically generated fraud samples, then serialized and deployed for real-time inference within the checkout pipeline. This dual approach ensures that the fraud detection module is rigorously validated before integration into the production checkout flow while maintaining separation between the computationally intensive training phase and the low-latency inference required at runtime.

3.2 System Architecture

The BlockBite system is organized into a four-layer architecture, extending the conventional three-layer design with an additional Fraud Detection Layer positioned between the Application Layer and the Blockchain Layer. A supporting Data Layer underpins all four layers. The architecture ensures separation of concerns, allowing each layer to be developed, tested, and deployed independently.

3.2.1 Presentation Layer (Frontend)

The presentation layer comprises the client-side web interface built with HTML5, CSS3, and vanilla JavaScript. It includes pages for menu browsing, cart management, checkout with wallet connectivity, user authentication, order tracking, and an admin dashboard with a dedicated fraud review panel. The frontend communicates with the backend layer via Firebase SDKs, interacts with the blockchain through MetaMask wallet integration using the ethers.js library, and communicates with the fraud detection microservice via HTTP REST calls.

3.2.2 Application Layer (Backend/Database)

The application layer consists of Firebase services including Firebase Authentication for user identity management, Cloud Firestore for real-time document storage of menus, orders, user profiles, fraud reports, and system configurations, and Firebase Storage for media assets such as menu images and user avatars. This layer handles business logic, order lifecycle management, cart operations, and administrative operations.

3.2.3 Fraud Detection Layer

The fraud detection layer is a dedicated microservice that processes order data through an Isolation Forest model to identify potentially fraudulent transactions before payment is finalized. This layer comprises three core components:

a. Feature Extraction Module: Before an order is submitted for payment, the checkout flow sends order data to a Flask-based fraud detection API. The feature extraction module transforms raw order attributes into a structured 15-dimensional feature vector. The extracted features include:

i. Order amount (log-transformed): The total order value in Naira, log-transformed to handle skewed distributions.

ii. Order amount deviation: The absolute deviation of the current order total from the user's historical average order total. Large deviations may indicate compromised account usage.

iii. User name pattern score: A score derived from the number of name words, where single-word or excessively long names are considered suspicious.

iv. Item diversity ratio: The ratio of unique menu items to total items in the order, where low diversity combined with high quantity may indicate bulk fraud.

v. Maximum item quantity: The highest quantity of any single menu item in the order, where abnormally large quantities may indicate testing behaviour.

vi. Order velocity: The number of orders placed by the user within the last 24 hours. High velocity is a strong indicator of automated or bulk fraudulent activity.

vii. Time-based anomaly score: An encoding of the order hour, where orders placed outside typical meal hours (e.g., 2 AM -- 6 AM) receive higher anomaly weights.

viii. Day-of-week score: Binary or weighted indicator for orders placed on unusual days compared to the user's historical pattern.

ix. Location mismatch flag: Binary indicator for whether the delivery address region or city differs significantly from the user's previously saved addresses.

x. Device fingerprint change flag: Binary indicator triggered when the user's browser or device fingerprint differs from previously observed fingerprints for that account.

xi. Phone number pattern score: A score based on digit length, repetitive digit frequency, and sequential pattern analysis to detect fake phone numbers.

xii. Address quality score: A score based on address length, presence of numeric identifiers, and street keywords.

xiii. Wallet connection flag: Binary indicator for whether the user has connected a MetaMask wallet, since fraudulent actors may skip wallet setup.

xiv. Delivery notes presence: Binary indicator for whether the user provided delivery instructions, as missing notes combined with vague addresses is a common fraud pattern.

xv. Referral absence flag: Binary indicator for orders placed without a referral code (since legitimate users often use referral discounts).

b. Isolation Forest Model: The trained Isolation Forest model, serialized using joblib, is loaded into memory when the microservice starts. The model consists of an ensemble of isolation trees, each built by recursively selecting random features and random split values to partition the feature space. Anomalous data points require fewer random partitions to isolate compared to normal points, resulting in shorter average path lengths across the ensemble. The anomaly score for a given order is computed as:

s(x) = 2^(-E(h(x)) / c(n))

where E(h(x)) is the average path length of the sample across all trees, and c(n) is the average path length of unsuccessful search in a binary search tree, used for normalisation.

c. Decision Engine: The decision engine applies a configurable anomaly threshold (default 0.6) to the model output. Orders with an anomaly score below the threshold proceed through the normal checkout pipeline. Orders with a score at or above the threshold are flagged for manual review. An additional set of hard-coded rules supplements the model by catching extreme red flags such as bulk ordering quantities above five units, total amounts exceeding 500,000 Naira, or suspicious phone number patterns that the Isolation Forest may not fully capture during early deployment.

3.2.4 Blockchain Layer

The blockchain layer consists of two Solidity smart contracts deployed across multiple EVM-compatible networks. The FoodOrder contract handles native ETH payments on Sepolia testnet and Base mainnet, while the FoodOrderToken contract handles ERC-20 USDT payments on BNB Smart Chain. Both contracts implement an escrow mechanism where customer payments are held in the contract until the restaurant confirms delivery, at which point funds are released. If an order is cancelled, the contract automatically refunds the payment to the customer's wallet. A FraudRecord contract or struct within the existing contracts logs fraud detection results on-chain for immutable audit trail purposes.

3.2.5 Data Layer

The data layer encompasses all persistent storage across the system. Firebase Firestore stores user profiles, menu items, orders, cart data, fraud reports, and system configuration documents. Blockchain state stores transaction records, escrow balances, and fraud record logs across the deployed smart contracts. The fraud detection microservice maintains its own local storage for the serialized model file and inference logs.

Figure 3.1 illustrates the four-layer system architecture showing the flow of data from the Presentation Layer through the Application Layer, to the Fraud Detection Layer for anomaly scoring, and finally to the Blockchain Layer for payment settlement, all underpinned by the Data Layer.

3.3 Development Tools and Technologies

The development tools and technologies used in building the BlockBite system are categorised into frontend, backend, blockchain, fraud detection, and supporting tools.

3.3.1 Frontend Technologies

a. HTML5: Markup language for structuring web pages including menu display, checkout forms, fraud alert overlays, and admin dashboard layouts.

b. CSS3: Styling language for responsive design, theming, and animations across all system interfaces including the fraud scan overlay animation.

c. JavaScript (Vanilla): Core programming language for implementing interactive functionality, DOM manipulation, client-side business logic, and HTTP REST calls to the fraud detection API endpoint.

d. Lucide Icons: Open-source icon library for consistent visual elements throughout the user interface.

3.3.2 Backend Technologies

a. Firebase Authentication: Cloud-based user authentication service supporting email/password login and anonymous session management.

b. Cloud Firestore: NoSQL document database for real-time storage and synchronisation of menus, orders, user profiles, fraud detection logs, and system configuration data.

c. Firebase Storage: Cloud storage service for hosting menu images and user avatar uploads.

d. Firebase Hosting: Static web hosting for deploying the frontend application.

3.3.3 Blockchain Technologies

a. Solidity: Object-oriented programming language for writing the FoodOrder and FoodOrderToken escrow smart contracts.

b. Hardhat: Development framework for compiling, testing, deploying, and debugging Ethereum smart contracts.

c. OpenZeppelin: Audited library of reusable smart contract components including ReentrancyGuard, Pausable, and the ERC-20 interface.

d. ethers.js: JavaScript library for interacting with Ethereum-based blockchains from the frontend, handling wallet connections, transaction signing, and smart contract function calls.

e. MetaMask: Browser extension cryptocurrency wallet enabling users to sign blockchain transactions from the web interface.

3.3.4 Fraud Detection Technologies

a. Python 3.9+: Programming language used for developing the fraud detection microservice, chosen for its rich ecosystem of machine learning and data processing libraries.

b. scikit-learn: Machine learning library providing the IsolationForest class used for training the anomaly detection model. The model is trained offline using the ensemble of isolation trees algorithm.

c. joblib: Library for serialising the trained Isolation Forest model to disk and loading it for inference, enabling efficient model persistence across microservice restarts.

d. NumPy: Library for numerical computing, used for efficient array operations during feature extraction and data preprocessing.

e. Pandas: Data manipulation library used for loading, cleaning, and transforming historical order data before model training and feature engineering.

f. Flask: Lightweight Python web framework used to expose the fraud detection model as a REST API endpoint. The microservice provides a single POST endpoint (/api/fraud/check) that accepts order data and returns anomaly scores.

g. FastAPI: Alternative Python web framework evaluated for the microservice implementation, offering automatic OpenAPI documentation, asynchronous request handling, and built-in input validation using Pydantic models.

The fraud detection microservice follows an offline training, online inference pattern. The Isolation Forest model is trained offline using historical order data supplemented with synthetic fraud samples. Once trained, the model is serialised with joblib and deployed alongside the Flask API server. At runtime, the checkout flow sends an HTTP POST request to the microservice with the order feature vector, and the API returns the anomaly score and a boolean flagged status. The fraud detection API communicates with the JavaScript frontend via standard HTTP REST calls, using fetch or XMLHttpRequest to send and receive JSON payloads. This architecture ensures that model inference does not block the main application thread and allows the model to be updated independently of the frontend or backend deployments.

3.3.5 Supporting Tools

a. Git: Version control system for managing source code across all project components.

b. Visual Studio Code: Integrated development environment for writing and debugging code.

c. npm: Package manager for installing JavaScript dependencies.

d. Node.js: JavaScript runtime used by Hardhat for smart contract development and deployment scripts.

e. Coingecko API: External price feed for real-time cryptocurrency-to-fiat conversion rates displayed during checkout.

3.4 System Development Methodology

The system was developed using a phased approach comprising six phases. The first five phases follow the original system development lifecycle for the web application and smart contracts, while the sixth phase addresses the fraud detection module specifically.

Phase 1: Requirements Analysis and Specification

This phase involved identifying the functional and non-functional requirements of the system through literature review and analysis of existing food ordering platforms. Requirements were documented for user authentication, menu management, cart operations, checkout and payment processing, blockchain integration, order tracking, admin dashboard, and fraud detection. The requirements specification defined the system scope, user roles (customer and admin), fraud detection performance targets (precision, recall, inference latency), and the technical constraints including browser compatibility, MetaMask wallet dependency, and fraud detection API availability.

Phase 2: System Design

During the design phase, the four-layer system architecture was defined. Entity relationship models were created for the Firestore database schema covering users, orders, menu items, transactions, system configurations, and fraud reports. Smart contract logic was designed for the escrow mechanism, including payment holding, delivery confirmation, cancellation, and automatic refund workflows. The fraud detection pipeline was designed with the feature extraction module (15-dimensional feature vector), Isolation Forest model, decision engine with configurable threshold, and API interface specification for HTTP REST communication with the frontend.

Phase 3: Frontend and Backend Development

The frontend web interface was developed using HTML5, CSS3, and vanilla JavaScript with a modular JavaScript architecture. Key pages developed included index.html (landing page), menu.html (menu browsing with search, filter, and sorting), cart.html (shopping cart management), checkout.html (delivery form, wallet connection, fraud scan overlay, and payment modal), login.html and register.html (authentication), orders.html (order history), profile.html (user settings), receipt.html (digital receipt), and admin.html (comprehensive admin dashboard with fraud review panel). Firebase services were integrated for authentication, Firestore database operations, and storage. The checkout page was designed to include the fraud scan overlay animation and HTTP REST call to the fraud detection API as part of the pre-payment flow.

Phase 4: Smart Contract Development

The FoodOrder.sol and FoodOrderToken.sol smart contracts were written in Solidity, incorporating OpenZeppelin libraries for security. The contracts implement the escrow pattern with functions for placing orders (with payment), confirming delivery (restaurant-only), and cancelling orders (customer-only with automatic refund). The FoodOrderToken contract includes an additional approval step for ERC-20 token spending. Contracts were compiled with Hardhat and deployed to Sepolia testnet for testing, with deployment configurations prepared for Base mainnet and BNB Smart Chain.

Phase 5: Integration and Testing

All system components were integrated and tested end-to-end. Frontend pages were connected to Firebase services for real-time data synchronisation. MetaMask wallet integration was implemented using ethers.js to connect the frontend with deployed smart contracts. The checkout flow was tested to verify that orders flow correctly from cart submission through fraud detection API calls to blockchain payment execution. Smart contracts were tested for correct escrow behaviour including payment holding, delivery confirmation, and refund on cancellation. The fraud detection API was tested independently and then integrated with the checkout page to ensure correct request/response handling, timeout management, and error recovery.

Phase 6: Fraud Detection Module Development

This phase focused specifically on building, training, evaluating, and integrating the Isolation Forest-based fraud detection module. The sub-phases included:

Phase 6a: Synthetic Fraud Data Generation: Since labelled fraud data was unavailable for the initial deployment, a data synthesis module was developed to programmatically generate synthetic fraud samples. The synthetic data engine was designed to create realistic anomalous order patterns that mimic known fraud behaviours, including abnormally high order totals, repetitive phone numbers across multiple orders, vague or incomplete delivery addresses, missing delivery notes, single-word customer names, bulk item quantities exceeding normal limits, orders placed during unusual hours (1 AM -- 5 AM), high order velocity (multiple orders within minutes), location mismatches between delivery address and user history, and device fingerprint changes from one order to the next. The synthetic data generator produced approximately 500 normal order samples and 50 anomalous samples per training cycle, maintaining a class imbalance consistent with real-world fraud scenarios where fraudulent transactions typically represent 1--10% of total orders. Both normal and anomalous samples were written to a CSV file for use in model training.

Phase 6b: Feature Engineering: Raw order attributes were transformed into the 15-dimensional feature vector described in Section 3.2.3. Feature engineering functions were implemented in Python using NumPy and Pandas to compute composite scores such as the phone number pattern score, address quality score, name pattern score, order velocity (orders per 24-hour window), time-based anomaly encoding, day-of-week deviation, location mismatch detection, and device fingerprint change detection. Numerical features were scaled appropriately to ensure that the Isolation Forest algorithm could effectively partition the feature space. Log transformation was applied to the order total to reduce skewness from high-value orders. Missing values were handled through zero-imputation or mean-imputation depending on the feature type.

Phase 6c: Model Training with Hyperparameter Tuning: The Isolation Forest model was trained using the scikit-learn IsolationForest class. The hyperparameters were configured through iterative experimentation on the synthetic dataset. The final configuration used n_estimators set to 100, providing a robust ensemble size that balances detection accuracy and inference speed. The contamination parameter was set to 0.05, reflecting the estimated proportion of fraudulent orders in the overall dataset (approximately 5%). The max_samples parameter was set to 'auto', allowing the algorithm to select min(256, n_samples) samples for each tree. The max_features parameter was set to the full feature set (15) to ensure all engineered features contributed to the anomaly detection process. Bootstrap was set to False to use sampling without replacement. Hyperparameter tuning was performed through a systematic grid search over n_estimators values [50, 100, 200], contamination values [0.05, 0.1, 0.15], and max_samples values ['auto', 128, 256]. The final configuration was selected based on the highest balanced F1-score on the validation set. The trained model was serialized using joblib.dump() and saved as isolation_forest_model.joblib for deployment.

Phase 6d: Model Evaluation: The trained model was evaluated on a held-out test set comprising 30% of the generated data. Evaluation metrics included precision (the proportion of flagged orders that are truly fraudulent), recall (the proportion of truly fraudulent orders that are correctly flagged), F1-score (the harmonic mean of precision and recall), and AUC-ROC (Area Under the Receiver Operating Characteristic curve, measuring the model's ability to distinguish between normal and anomalous orders across all threshold values). Confusion matrix analysis was conducted to understand false positive and false negative rates. Feature importance was assessed by examining the average depth at which each feature was used for splitting across all trees, identifying which features contributed most significantly to the anomaly detection process. The model was considered acceptable if it achieved a precision of at least 85% to minimise disruption to legitimate orders, a recall sufficient to catch a meaningful proportion of fraudulent attempts, and an AUC-ROC above 0.85 indicating strong discriminatory power.

Phase 6e: API Development and Integration with Checkout Flow: The trained model was serialised using joblib and deployed within a Flask microservice exposing a single REST endpoint (/api/fraud/check). The checkout page was modified to include a pre-payment fraud scan step triggered when the user clicks the Pay button. The frontend collects delivery details and order attributes, constructs the 15-dimensional feature vector, and sends it to the Flask API endpoint via an HTTP POST request with a JSON payload. An animated scan overlay is displayed while awaiting the anomaly score response. The checkout flow is designed to await the fraud detection result before proceeding to the blockchain payment step, ensuring that no blockchain transaction is initiated for flagged orders. If the fraud detection API is unavailable or returns an error, the system defaults to allowing the order to proceed while logging the failure for admin review, ensuring that API downtime does not block legitimate orders.

3.5 System Flowchart

The system flowchart illustrates the end-to-end order processing pipeline from customer login through order delivery, incorporating the fraud detection step triggered when the user initiates payment.

The flowchart proceeds as follows:

1. Start: The customer accesses the BlockBite platform.

2. Login/Register: The customer authenticates using Firebase Auth with email and password.

3. Browse Menu: The customer views available menu items, applies category filters, and searches for specific items.

4. Add to Cart: The customer selects menu items and quantities, which are added to the shopping cart.

5. View Cart: The customer reviews selected items, adjusts quantities, and sees the running total.

6. Proceed to Checkout: The customer navigates to the checkout page.

7. Fill Delivery Details: The customer enters delivery name, phone number, delivery address, and optional delivery notes.

8. Apply Referral (Optional): The customer may enter a referral code to receive a discount.

9. Connect Wallet: The customer connects their MetaMask wallet and selects the desired payment network (Sepolia, Base, or BSC).

10. Click Pay: The customer clicks the Pay button to initiate the payment process.

11. Run Fraud Detection Check: Order data is sent to the Fraud Detection API. The feature extraction module transforms the raw order data into a 15-dimensional feature vector. The Isolation Forest model computes an anomaly score.

    a. If the anomaly score is below the threshold (default 0.6) and no hard rules are triggered: The order is classified as normal. Proceed to step 12.

    b. If the anomaly score equals or exceeds the threshold, or hard rules are triggered: The order is flagged as potentially fraudulent. Proceed to step 13.

12. Process Blockchain Payment: The payment modal is displayed. For native ETH payments, the customer confirms the transaction directly. For USDT payments, an approval step is required first. Once confirmed, the smart contract holds the payment in escrow. Proceed to step 14.

13. Flagged Order Handling: A fraud alert overlay is displayed showing the anomaly score percentage and the specific reasons for the flag. The customer is given the option to cancel the order or proceed with verification.

    a. If the customer cancels: The order is aborted. A fraud report document is written to the fraud_reports collection in Firestore. Proceed to step 19 (End).

    b. If the customer chooses to proceed: An identity verification email is sent via EmailJS. Upon successful verification, the order is overridden as verified, the admin is notified, and the order proceeds to blockchain payment (step 12).

14. Order Confirmation: After payment is confirmed on the blockchain, the order is created in Firestore with status "pending", and the fraud detection result (score, flagged status, final disposition) is logged to the fraud_reports collection.

15. Admin Notification: The admin dashboard receives a real-time update of the new order. For flagged orders that were verified, the admin receives a notification indicating a potential fraud risk was detected but overridden.

16. Restaurant Prepares Order: The admin reviews incoming orders and updates the order status through the dashboard.

17. Order Delivered: The delivery is completed, and the status is updated to "delivered".

18. Smart Contract Release: Upon delivery confirmation from the admin, the smart contract releases the held payment to the restaurant's wallet.

19. End: The order lifecycle is complete.

Figure 3.2 shows the complete system flowchart with the integrated fraud detection decision point.

3.6 Data Flow Design

The data flow design describes how information moves through the system for three primary actors: the customer, the admin, and the fraud detection module.

3.6.1 Customer Data Flow

The customer data flow begins at the landing page and proceeds through menu browsing, cart management, checkout, payment, and order tracking. Customer authentication data flows through Firebase Auth for login and session management. Order data flows from the cart through the checkout form to Firestore, with payment data flowing through MetaMask to the blockchain smart contract. Customer profile data including saved addresses and order history is stored in Firestore and retrieved on the profile and orders pages. When the customer initiates payment, order data is additionally routed to the fraud detection API for anomaly scoring before the blockchain transaction is submitted.

3.6.2 Admin Data Flow

The admin data flow centres on the admin dashboard, which reads data from Firestore collections including orders, users, transactions, menu items, and fraud reports. The admin performs CRUD operations on menu items, updates order statuses (pending, confirmed, preparing, delivered), manages user accounts, reviews system configuration settings, and accesses fraud reports through a dedicated Fraud Review panel. Admin actions that update order statuses may trigger smart contract interactions, such as confirming delivery to release escrowed payments. The fraud review panel presents flagged orders with anomaly scores, feature breakdowns, and status, allowing the admin to mark orders as verified (false positive), blocked (confirmed fraud), or pending further review.

3.6.3 Fraud Detection Data Flow

The fraud detection data flow operates as a sub-process within the customer checkout flow and is triggered when the customer initiates payment. The data flow proceeds through the following stages:

Stage 1 - Order Data Collection: The checkout page collects the following data points: order total, items array (with IDs and quantities), delivery name, delivery phone number, delivery address, delivery notes, user authentication status (new or returning), referral code presence, wallet connection status, user's order history (for velocity and deviation calculations), current timestamp (for time-based features), and device fingerprint (for device change detection).

Stage 2 - Feature Vector Extraction: The collected data is transformed into a 15-dimensional numerical feature vector by the feature extraction module. Features computed include log-transformed order total, order amount deviation from user average, user name pattern score, item diversity ratio, maximum item quantity, order velocity (count of orders in last 24 hours), time-based anomaly encoding, day-of-week score, location mismatch flag, device fingerprint change flag, phone number pattern score, address quality score, wallet connection flag, delivery notes presence, and referral absence flag.

Stage 3 - API Request: The frontend sends an HTTP POST request to the Flask fraud detection API endpoint (/api/fraud/check) containing the 15-dimensional feature vector as a JSON payload.

Stage 4 - Isolation Forest Scoring: The Flask API receives the request, loads the pre-trained Isolation Forest model from the joblib serialised file, and computes the anomaly score by passing the feature vector through each of the 100 isolation trees. The decision function calculates the average path length and converts it to an anomaly score between 0 and 1.

Stage 5 - Decision: The decision engine compares the anomaly score against the configured threshold (default 0.6).

a. If anomaly score < threshold AND no hard rules violated: The API returns {"flagged": false, "score": <float>, "threshold": <float>}. The checkout flow proceeds to the blockchain payment modal.

b. If anomaly score >= threshold OR any hard rule violated: The API returns {"flagged": true, "score": <float>, "threshold": <float>, "hardFlagged": <bool>}. The checkout flow displays the fraud alert overlay.

Stage 6 - Flagged Order Handling: When an order is flagged, the customer is shown the fraud alert overlay with the anomaly score percentage, the specific reasons for the flag, and options to either cancel or proceed with verification. If the customer chooses to proceed, an email verification code is sent via EmailJS. Upon successful verification, the order is overridden, the admin is notified via dashboard notification, and the order proceeds to blockchain payment. If the customer cancels, the order is aborted and a fraud report document is written to the fraud_reports Firestore collection.

Stage 7 - Results Logging: All fraud detection results, including the anomaly score, flagged status, hard rule matches, and final disposition (verified override, cancelled, or clean), are logged to the fraud_reports collection in Firestore. This logging serves both as an audit trail for compliance and as a growing dataset for periodic model retraining and performance monitoring. Additionally, a summary record may be logged to the blockchain via the FraudRecord data structure for immutable on-chain auditability.

Figure 3.3 illustrates the fraud detection data flow showing the sequence of interactions between the frontend checkout page, the Flask fraud detection API, the Isolation Forest model, and Firestore logging.

3.7 Security Considerations

Security is addressed at multiple layers of the system, including the smart contract layer, the frontend, the data storage layer, and the fraud detection module.

3.7.1 Smart Contract Security

The escrow smart contracts incorporate several security measures. The ReentrancyGuard from OpenZeppelin prevents reentrancy attacks during payment transfers. The Pausable contract allows emergency halting of contract operations if vulnerabilities are detected. The contracts use the Checks-Effects-Interactions pattern to prevent state manipulation before external calls. Only the contract owner (the restaurant admin address) can confirm delivery, preventing customers from prematurely releasing their own payments. Orders can only be cancelled by the customer who placed them, and refunds are automatically issued to the original wallet address. All functions include explicit require statements to validate state transitions.

3.7.2 Frontend Security

The frontend implements input validation for all form fields including delivery details and registration data. The system uses Firebase Authentication with email verification to validate user identities. hCaptcha is integrated on the checkout page to prevent automated bot submissions. The Ethers.js library handles secure transaction signing through MetaMask, ensuring private keys never leave the user's browser. Content Security Policy headers are configured to prevent XSS attacks, and a PWA service worker enables HTTPS-based secure communication.

3.7.3 Data Security

All sensitive data is stored in Firebase Firestore with security rules that restrict access based on user authentication. Firestore security rules ensure that users can only read and write their own data, while admin operations require custom claim verification. No private keys or sensitive credentials are stored in the client-side code. API keys for third-party services (EmailJS, hCaptcha) are configured with domain restrictions where supported.

3.7.4 Fraud Detection Security

The fraud detection module introduces additional security considerations specific to the machine learning component.

a. Model Protection: The serialised Isolation Forest model file is stored securely on the Flask microservice server and is not exposed through any public endpoint. Only the inference endpoint is accessible, and it accepts only feature vectors rather than raw order data, preventing adversarial probing of the model structure. The API endpoint is secured with an API key or token that the frontend includes in request headers, preventing unauthorised access to the fraud detection service.

b. Input Validation for Fraud Detection API: The fraud detection API implements strict input validation for all incoming requests. The API validates that the feature vector contains exactly 15 numerical values, that each value falls within expected ranges, and that no malicious payloads are embedded. Invalid requests are rejected with appropriate HTTP error codes before reaching the model inference engine.

c. Adversarial Attack Mitigation: The system employs hard-coded rules as a supplemental layer to catch edge cases that the Isolation Forest model may miss, including scenarios where an adversary intentionally crafts features to evade the model. The combination of unsupervised anomaly detection with fixed rule-based checks provides defence-in-depth against adversarial manipulation.

d. Regular Retraining Schedule: The fraud detection model is designed to be retrained periodically as new order data accumulates. A retraining schedule of every two weeks is recommended during initial deployment, transitioning to monthly retraining once the model stabilises. Retraining can be triggered manually from the admin dashboard (via a Retrain Model button in the Fraud Review panel) or scheduled as an automated batch job. Retraining on updated data ensures that the model adapts to evolving fraud patterns and reduces performance degradation over time. The retraining pipeline automatically incorporates newly labelled fraud reports (from admin reviews) into the training dataset.

e. False Positive Monitoring and Threshold Adjustment: A dedicated fraud review panel in the admin dashboard lists all flagged orders with their anomaly scores, feature breakdowns, and current statuses. Administrators can mark flagged orders as verified (false positive), blocked (confirmed fraud), or leave them for further review. This feedback loop creates a labelled dataset that can be used for future supervised learning or for adjusting the anomaly threshold. The admin dashboard displays a false positive rate metric, allowing administrators to monitor whether the current threshold is too aggressive or too permissive and adjust it accordingly in real-time.

f. Audit Logging: Every fraud detection check is logged to Firestore with a timestamp, anomaly score, flagged status, feature vector snapshot (anonymised), and final disposition. This audit trail provides accountability and enables forensic analysis of fraud patterns, as well as serving as ground truth data for evaluating model performance over time.

3.8 System Requirements

The system requirements are divided into hardware requirements and software requirements for both the development environment and the end-user environment.

3.8.1 Hardware Requirements

a. Development Server: A computer with at least 8 GB RAM, a multi-core processor, and 50 GB of available storage for running the blockchain node, Firebase emulator, and fraud detection microservice during development.

b. Client Device: Any device with a modern web browser (Chrome, Firefox, Edge, or Safari) and an internet connection. A screen resolution of at least 1024 x 768 is recommended for optimal user experience.

3.8.2 Software Requirements

a. Operating System: Windows 10 or later, macOS 11 or later, or any Linux distribution with kernel version 5.x or later.

b. Web Browser: Google Chrome 90+, Mozilla Firefox 88+, Microsoft Edge 90+, or Safari 14+ with MetaMask browser extension installed.

c. MetaMask: Browser extension cryptocurrency wallet version 10.x or later.

d. Node.js: Version 16.x or later for running the Hardhat development framework.

e. npm: Version 8.x or later for managing project dependencies.

f. Hardhat: Development framework version 2.12 or later for smart contract compilation and deployment.

g. Solidity Compiler: Version 0.8.18 or later, managed through Hardhat.

h. Python: Version 3.9 or later for developing and running the fraud detection microservice.

i. scikit-learn: Version 1.2 or later for the Isolation Forest model implementation.

j. joblib: Version 1.2 or later for model serialisation and deserialisation.

k. Flask: Version 2.3 or later for the fraud detection REST API server.

l. FastAPI: Alternative ASGI web framework for the fraud detection microservice, evaluated for asynchronous request handling and automatic API documentation generation.

m. NumPy: Version 1.24 or later for numerical computing during feature extraction.

n. Pandas: Version 1.5 or later for data processing and manipulation during model training and feature engineering.

o. Firebase Project: A Firebase project with Authentication, Firestore, and Storage services enabled.

p. Git: Version 2.30 or later for version control.

q. Internet Connection: Required for accessing Firebase services, blockchain networks, and external APIs.
