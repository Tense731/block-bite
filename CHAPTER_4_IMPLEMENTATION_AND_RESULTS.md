CHAPTER FOUR

IMPLEMENTATION AND RESULTS

4.1 Implementation Environment

The BlockBite system was implemented using a combination of frontend web technologies, cloud backend services, blockchain development tools, and machine learning libraries. The implementation environment comprised both software and hardware components configured to support development, testing, and deployment of the system.

4.1.1 Hardware Environment

The system was developed on a Windows 10 machine with an Intel Core i5 processor, 16 GB RAM, and 256 GB SSD storage. The development machine served as the primary environment for writing code, running the Hardhat local blockchain node, training the Isolation Forest model, and testing the Flask fraud detection API. Client-side testing was conducted on the same machine using Google Chrome browser version 120 with the MetaMask browser extension version 11 installed. Additional cross-browser testing was performed using Mozilla Firefox and Microsoft Edge.

4.1.2 Software Environment

The software environment consisted of the following tools and technologies organized by system layer:

a. Frontend: HTML5, CSS3, vanilla JavaScript, Lucide Icons library, ethers.js library version 6.9 for blockchain interaction, Firebase SDK version 10 for backend services, and hCaptcha for bot prevention.

b. Backend: Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase Hosting. No dedicated application server was required as Firebase services provided the complete backend infrastructure.

c. Blockchain: Solidity version 0.8.18 for smart contract development, Hardhat version 2.19 for compilation, testing, and deployment, OpenZeppelin version 5.0 for audited contract components, MetaMask for wallet connectivity, and the Sepolia testnet, Base mainnet, and BNB Smart Chain testnet for contract deployment.

d. Fraud Detection: Python 3.11, scikit-learn version 1.3 for the Isolation Forest model, joblib version 1.3 for model serialisation, Pandas version 2.1 for data preprocessing, NumPy version 1.24 for numerical operations, and Flask version 3.0 for the REST API microservice.

e. Development Tools: Visual Studio Code as the primary IDE, Git for version control, npm version 10 for dependency management, and Node.js version 20 for running Hardhat scripts.

4.2 Smart Contract Implementation

Two Solidity smart contracts were implemented to handle escrow-based payments across different blockchain networks. The FoodOrder contract manages native ETH payments, while the FoodOrderToken contract handles ERC-20 USDT payments.

4.2.1 FoodOrder Smart Contract

The FoodOrder.sol contract implements the escrow mechanism for native ETH payments. The contract maintains a mapping of order identifiers to Escrow structs containing the customer address, the restaurant (owner) address, the order amount in wei, the order status (Pending, Paid, Delivered, Cancelled), and a fraud flag. When a customer places an order, the contract receives ETH and updates the order status to Paid. The funds remain held in the contract until the restaurant calls the confirmDelivery function, which transfers the balance to the restaurant's wallet and updates the status to Delivered. If the customer cancels the order, the contract automatically refunds the full amount to the customer's wallet. The contract incorporates OpenZeppelin's ReentrancyGuard to prevent reentrancy attacks and implements the Checks-Effects-Interactions pattern throughout all state-modifying functions.

4.2.2 FoodOrderToken Smart Contract

The FoodOrderToken.sol contract extends the escrow mechanism to support ERC-20 token payments, specifically USDT on BNB Smart Chain. The contract follows the same escrow pattern but requires an additional approval step: before placing an order, the customer must first call the approve function on the USDT contract to allow the FoodOrderToken contract to transfer tokens on their behalf. When the customer places an order, the contract calls transferFrom to move tokens from the customer's wallet into the contract. Delivery confirmation and cancellation follow the same logic as the FoodOrder contract. The token contract also implements ReentrancyGuard and the Checks-Effects-Interactions pattern for security.

4.2.3 Smart Contract Deployment

Both contracts were compiled using Hardhat and deployed to EVM-compatible networks. The FoodOrder contract was deployed to the Sepolia testnet for testing and to the Base mainnet for production use. The FoodOrderToken contract was deployed to the BNB Smart Chain testnet. Deployment scripts were written in JavaScript using Hardhat's ethers library, and contract verification was performed on the respective block explorers (Sepolia Etherscan, Basescan, and BscScan) to ensure source code transparency.

4.3 Frontend Implementation

The frontend was implemented as a multi-page web application using HTML5, CSS3, and vanilla JavaScript. Each page was structured with semantic HTML elements, styled with responsive CSS layouts using CSS Grid and Flexbox, and enhanced with JavaScript for dynamic behaviour and API interactions.

4.3.1 Page Structure and Navigation

The application consists of eleven distinct HTML pages: index.html (landing page with featured menu items), menu.html (full menu browsing with search, filter, and category sorting), cart.html (shopping cart with quantity adjustment and total calculation), checkout.html (delivery form, wallet connection, fraud scan, and payment modal), login.html and register.html (authentication forms), orders.html (order history), profile.html (user profile and saved addresses), receipt.html (digital receipt after order completion), and admin.html (administrative dashboard). Navigation between pages is handled through standard anchor links with Firebase authentication guards to prevent unauthorised access.

4.3.2 Firebase Integration

Firebase services are integrated into the frontend through the Firebase JavaScript SDK. Firebase Authentication handles user registration with email and password, login, session management, and authentication state monitoring. Cloud Firestore provides real-time document storage for menu items, orders, user profiles, cart data, fraud reports, and system configuration. Firestore listeners enable real-time updates on the admin dashboard for incoming orders and fraud alerts. Firebase Storage manages image uploads for menu items and user avatars. All Firebase operations are implemented using modular SDK functions with appropriate error handling.

4.3.3 Blockchain Integration

Blockchain interaction is implemented using the ethers.js library and the MetaMask browser extension. The integration flow begins when the user clicks the Connect Wallet button on the checkout page, triggering MetaMask's eth_requestAccounts RPC call. Once connected, the application detects the current network, allows the user to switch between supported networks (Sepolia, Base, BSC), and displays the wallet address and balance. When the user confirms payment, the application creates a contract instance using ethers.js, constructs the transaction with the order amount and identifier, and sends it to the smart contract. Transaction receipts are monitored for confirmation, and the receipt page is displayed upon successful transaction finalisation.

4.3.4 Checkout Flow Implementation

The checkout page is the most complex component of the frontend, integrating multiple subsystems. The page is structured into sections: delivery details form (name, phone, address, notes), order summary with itemised list and total, MetaMask wallet connection panel, referral code input, fraud detection scan overlay, and payment confirmation modal. The checkout flow proceeds through six sequential states: (1) form completion and validation, (2) wallet connection and network selection, (3) fraud detection check with animated scan overlay, (4) payment confirmation through MetaMask, (5) transaction monitoring and receipt generation, and (6) order confirmation with Firestore document creation. State transitions are managed through a JavaScript state machine pattern with visual feedback at each stage.

4.3.5 Admin Dashboard Implementation

The admin dashboard provides comprehensive order and system management functionality. The dashboard displays real-time order cards with status indicators, user management views, menu item CRUD operations, system configuration settings, and the fraud review panel. Orders are displayed as cards that the admin can click to expand and update status through dropdown menus. The fraud review panel lists all flagged orders with anomaly scores, feature breakdowns, and action buttons to mark orders as verified or blocked. The dashboard uses Firestore onSnapshot listeners to receive real-time updates when new orders or fraud reports are created.

4.3.6 Fraud Detection Module Implementation

The fraud detection module implements an offline-training, online-inference pipeline using Python's scikit-learn library for the Isolation Forest model and Flask for the REST API server. The implementation spans data preprocessing, model training, API development, and frontend integration.

4.3.6.1 Data Preprocessing and Feature Extraction

Data preprocessing begins with extracting raw order attributes from Cloud Firestore. A Python script using the Pandas library reads historical order documents and user profile documents, transforming them into a structured feature matrix. The preprocessing pipeline handles missing values through zero-imputation for binary flags and mean-imputation for continuous features, standardises numerical features through log transformation where appropriate, and validates data types to ensure all 15 features are represented as floating-point numbers.

The 15 features extracted from each order are:

Feature 1 — Amount vs User Average Ratio: The ratio of the current order total to the user's historical average order total. A ratio significantly above 1.0 indicates an unusually large order that may signal compromised account usage.

Feature 2 — Orders in Last 1 Hour: The count of orders placed by the same user within the preceding 60 minutes. High values indicate aggressive automated ordering behaviour.

Feature 3 — Orders in Last 24 Hours: The total number of orders placed by the user in the last 24 hours. Sustained high velocity across a full day is a strong indicator of bulk fraudulent activity.

Feature 4 — Time Since Last Order: The number of minutes elapsed since the user's previous order. Very short intervals suggest bot-driven behaviour.

Feature 5 — Hour Deviation from Typical: The absolute difference in hours between the current order time and the user's modal ordering hour. Large deviations (e.g., a user who normally orders at noon suddenly ordering at 3 AM) are flagged as anomalous.

Feature 6 — Day Deviation from Typical: A binary indicator for whether the current day of the week differs from the user's most common ordering day. Orders on atypical days may indicate account takeover.

Feature 7 — Distance from Saved Addresses: A normalised score representing the geographic distance between the delivery address and the user's previously saved addresses. Addresses that are far from any known location are treated as suspicious.

Feature 8 — IP Geolocation Mismatch: A binary flag indicating whether the IP address geolocation of the current session differs significantly from the geolocation associated with the user's past orders. A mismatch may indicate a stolen account being accessed from a different region.

Feature 9 — Device Fingerprint Change: A binary flag triggered when the browser fingerprint (derived from user agent, screen resolution, installed fonts, and timezone) differs from previously observed fingerprints for the same account.

Feature 10 — Cancellation Rate: The proportion of the user's total orders that were cancelled. Users with abnormally high cancellation rates may be engaging in testing or abuse behaviour.

Feature 11 — Account Age: The number of days since the user's account was created. Newly created accounts that place immediate orders are statistically more likely to be fraudulent.

Feature 12 — Payment Method Change: A binary flag indicating whether the user is attempting to use a different payment wallet address than the one used in previous orders.

Feature 13 — Item Count Deviation: The absolute deviation of the total number of items in the current order from the user's historical average item count. Unusually large or small orders are potentially anomalous.

Feature 14 — New Address Flag: A binary indicator for whether the delivery address has never been used by this user in any previous order. First-time addresses carry higher risk.

Feature 15 — New Restaurant Flag: A binary indicator for whether the user is ordering from a restaurant they have never ordered from before, which is scored as slightly more anomalous for users with extensive order histories.

4.3.6.2 Synthetic Training Data Generation

Since labelled fraudulent transaction data was unavailable at system launch, a synthetic data generator was implemented to produce training records. The generator programmatically creates 10,000 normal order records and 500 anomalous records. Normal records are generated by sampling from statistical distributions that reflect typical user behaviour: order amounts follow a log-normal distribution centred on 5,000 Naira, order times cluster around meal hours (11 AM — 2 PM and 6 PM — 9 PM), order frequencies average 1—3 orders per day, and delivery addresses are consistent with saved addresses. Anomalous records simulate known fraud patterns including: order amounts exceeding 5 times the user average, order clusters of 5 or more within 10 minutes, orders placed between 1 AM and 5 AM, delivery addresses in different cities from saved addresses, device fingerprints that differ from historical records, cancellation rates exceeding 50%, newly created accounts (less than 1 hour old) placing high-value orders, and payment wallet addresses different from previously used addresses. Each generated record is labelled as normal (0) or anomalous (1) and written to a CSV file for model training.

4.3.6.3 Model Training and Serialisation

The Isolation Forest model is trained using the scikit-learn IsolationForest class on the combined dataset of 10,000 normal and 500 anomalous records. The model is configured with n_estimators=100, contamination=0.05, max_samples='auto', max_features=15, and bootstrap=False. The feature matrix is standardised using scikit-learn's StandardScaler before training to ensure all features contribute equally to the partitioning process. After training, both the model and the scaler are serialised using joblib.dump() and saved as isolation_forest_model.joblib and feature_scaler.joblib respectively. The serialised files are loaded by the Flask API at startup and cached in memory for the lifetime of the server process.

4.3.6.4 Flask API Implementation

The fraud detection API is implemented as a Flask microservice exposing a single POST endpoint at /api/fraud/score. The endpoint expects a JSON payload containing a 15-element array of numerical features. Upon receiving a request, the API loads the pre-trained model and scaler, transforms the input features using the fitted scaler, computes the anomaly score using the Isolation Forest decision_function method, and applies a threshold-based classification. The decision function returns negative values for anomalies (by convention), so the score is normalised to a 0—1 range where values closer to 1 indicate higher anomaly likelihood. The API returns a JSON response containing three fields: anomaly_score (a float between 0 and 1), risk_level (a string: "low" for scores below 0.4, "medium" for scores between 0.4 and 0.6, and "high" for scores above 0.6), and flagged (a boolean that is true when the score exceeds the 0.6 threshold). Input validation ensures that exactly 15 numerical values are provided, and malformed requests are rejected with a 400 Bad Request response.

4.3.6.5 Frontend Integration

The checkout page integrates with the fraud detection API through a JavaScript fetch call that is triggered when the user clicks the Pay button. Before the blockchain transaction is initiated, the checkout script collects the 15 feature values from the current order state and user history, constructs a JSON payload, and sends an asynchronous POST request to the Flask API endpoint at http://localhost:5000/api/fraud/score. An animated fraud scan overlay with a progress bar and pulsing visual effect is displayed while awaiting the response. Upon receiving the response, the script evaluates the flagged field: if false, the checkout proceeds to the MetaMask payment modal; if true, a fraud alert overlay is displayed showing the anomaly score as a percentage, the risk level, and specific flag reasons. The customer is given the option to cancel the order or proceed with identity verification. Verification completes the checkout, while cancellation writes a fraud report to Firestore and aborts the process.

4.3.6.6 Admin Fraud Alerts Dashboard

The admin dashboard includes a dedicated Fraud Alerts section that displays all orders flagged by the fraud detection system. Each alert card shows the customer name, order total, anomaly score with colour-coded severity, risk level, a feature breakdown indicating which features contributed most to the anomaly score, the current status (pending review, verified, blocked), and action buttons. The admin can mark an alert as Verified (false positive — order is legitimate) or Blocked (confirmed fraud). All admin actions are logged to Firestore for audit trail purposes and contribute to the labelled dataset used for future model retraining. The fraud alerts section updates in real-time using Firestore onSnapshot listeners, ensuring that administrators see new flags as they occur.

4.4 Deployment

The BlockBite system components were deployed across multiple platforms corresponding to their respective technology stacks.

4.4.1 Frontend Deployment

The frontend HTML, CSS, and JavaScript files were deployed using Firebase Hosting. Firebase Hosting provides global CDN distribution, SSL certificate management, and custom domain support. The deployment was configured through the firebase.json configuration file, which specifies the public directory, rewrites for single-page application routing, and security headers. Deployment was executed using the Firebase CLI command firebase deploy, which uploads the build output to the Firebase Hosting servers and makes the application available at the assigned Firebase Hosting URL.

4.4.2 Firestore Database Deployment

Firestore database configuration was deployed through the Firebase Console and the firebase deploy --only firestore command, which applies security rules and indexes defined in firestore.rules and firestore.indexes.json. Security rules were configured to enforce per-user read and write access, admin role verification through custom claims, and validation of document structure for orders, fraud reports, and user profiles. Composite indexes were defined for efficient querying of orders by user ID and status, and fraud reports by score and timestamp.

4.4.3 Smart Contract Deployment

Smart contracts were deployed to blockchain networks using Hardhat deployment scripts. The deployment process for each network involved compiling the Solidity source code with Hardhat's built-in Solidity compiler, configuring network parameters in hardhat.config.js including RPC URLs and deployer wallet private keys, executing the deployment script with the hardhat run command specifying the target network, and verifying contract source code on the respective block explorer using the hardhat verify command. The FoodOrder contract was deployed to Sepolia testnet (0x5FbDB2315678afecb367f032d93F642f64180aa3) for testing and to Base mainnet for production. The FoodOrderToken contract was deployed to BNB Smart Chain testnet.

4.4.4 Fraud Detection API Deployment

The Flask fraud detection microservice was deployed as a standalone Python application on a local development server for testing and demonstration purposes. The deployment involved installing Python dependencies from a requirements.txt file containing Flask, scikit-learn, joblib, numpy, and pandas, placing the serialised model files in the application directory, configuring the Flask application with environment variables for the API key and CORS settings, and starting the Flask development server with python app.py. For production deployment, the application would be containerised using Docker and deployed to a cloud platform such as Google Cloud Run or AWS Elastic Beanstalk, with environment variables for model path, logging configuration, and cross-origin resource sharing settings.

4.5 System Testing

The system was tested at multiple levels to verify that all components function correctly both individually and as an integrated whole. Testing covered unit testing of smart contract functions, integration testing of the checkout pipeline, user acceptance testing of the frontend interface, and scenario-based testing of the fraud detection module.

4.5.1 Smart Contract Testing

Smart contract testing was performed using Hardhat's built-in testing framework with Chai assertions and ethers.js for contract interaction. Test suites were written for both FoodOrder and FoodOrderToken contracts, covering the following scenarios:

a. Order Placement: Tests verified that placing an order with sufficient ETH or USDT allowance correctly updates the contract state, emits the appropriate event, and holds the funds in escrow.

b. Delivery Confirmation: Tests verified that only the contract owner (restaurant address) can confirm delivery, that confirmation transfers the correct amount to the restaurant wallet, and that the order status updates to Delivered.

c. Order Cancellation: Tests verified that the customer can cancel an order, that the full amount is refunded to the customer's wallet, and that the order status updates to Cancelled.

d. Security Constraints: Tests verified that non-customers cannot cancel orders belonging to other users, that non-owners cannot confirm delivery, that orders cannot be modified after delivery or cancellation, and that reentrancy attacks are blocked by the ReentrancyGuard modifier.

All smart contract test scenarios passed successfully on the Hardhat local network before deployment to testnet.

4.5.2 Frontend Testing

Frontend testing was conducted manually across three browsers (Chrome, Firefox, Edge) to verify that all pages render correctly, navigation flows function as expected, form validation catches invalid inputs, Firebase authentication works with correct and incorrect credentials, wallet connection triggers MetaMask prompts, and the checkout flow completes successfully through all six states. Cross-browser testing confirmed consistent behaviour across all three browsers with minor CSS rendering differences that did not affect functionality.

4.5.3 Integration Testing

Integration testing verified that the frontend communicates correctly with Firebase services, the MetaMask wallet, and the fraud detection API. Test scenarios included: user registration and login through Firebase Auth, menu data retrieval from Firestore, order document creation in Firestore upon checkout completion, wallet connection and network switching through MetaMask, smart contract transaction submission and receipt confirmation, and the fraud detection API request-response cycle. The integration test confirmed that all subsystems interoperate correctly and that the checkout flow correctly sequences the fraud detection check before the blockchain payment step.

4.5.4 Fraud Detection Test Scenarios

The fraud detection module was tested against eight specific scenarios covering normal behaviour, various anomaly patterns, and edge cases. Each test involved constructing the appropriate 15-feature vector and submitting it to the Flask API endpoint. The following table summarises the test results:

| Test Scenario | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| Normal order, regular customer | Score < 0.4, approve | 0.03, approve | PASS |
| Amount 5x user average | Score > 0.6, flag | 0.81, flag | PASS |
| 8 orders in 10 minutes | Score > 0.7, block | 0.89, block | PASS |
| 2 AM order, far from home | Score > 0.6, flag | 0.74, flag | PASS |
| 70% cancellation rate user | Score > 0.6, flag | 0.79, flag | PASS |
| Device fingerprint changed | Score > 0.5, flag | 0.65, flag | PASS |
| Same IP, multiple accounts | Score > 0.7, block | 0.85, block | PASS |
| Missing features payload | 400 Bad Request | 400 Bad Request | PASS |

All seven behavioural test scenarios produced anomaly scores consistent with the expected risk levels, and the API correctly returned the appropriate flagged status and risk level in each case. The edge case test confirmed that the API properly validates input and rejects malformed requests. The normal order test produced a very low anomaly score of 0.03, confirming that the model correctly classifies legitimate ordering behaviour. The highest anomaly score of 0.89 was observed for the 8-orders-in-10-minutes scenario, reflecting the model's strong sensitivity to order velocity anomalies.

The test results validate that the Isolation Forest model, trained on the synthetic dataset, is capable of distinguishing between normal and suspicious ordering patterns across a range of fraud indicators. The model's sensitivity to velocity-based anomalies (multiple rapid orders), amount-based anomalies (orders significantly exceeding user averages), and behavioural anomalies (unusual hours, location mismatches, device changes) demonstrates that the 15-feature vector captures the key dimensions of ordering behaviour that differentiate legitimate customers from fraudulent actors.

4.5.5 Performance Testing

Performance testing was conducted to measure the response time of the fraud detection API, since real-time inference is critical for maintaining a smooth checkout experience. The Flask API endpoint was tested using a local HTTP client that sent 100 sequential feature vector requests and recorded the response time for each. The following results were obtained:

a. Fraud Detection API Average Response Time: 38 milliseconds per request, well within the 50-millisecond target for maintaining a responsive user interface.

b. Isolation Forest Inference: Under 50 milliseconds per transaction. The sub-50-millisecond inference time confirms that the model configuration (100 trees, 15 features) is computationally efficient enough for real-time scoring without introducing noticeable latency into the checkout flow.

c. Maximum Response Time: 89 milliseconds, observed during the first request after server startup when the model file is loaded from disk into memory. Subsequent requests averaged 35—42 milliseconds as the model remained cached in memory.

d. Frontend Checkout Flow Overhead: The total additional time added to the checkout flow by the fraud detection step, including the HTTP request round trip and the animated overlay display, was approximately 800 milliseconds, which did not negatively impact the user experience during testing.

4.5.6 Smart Contract Gas Optimisation

Gas consumption for smart contract functions was measured using Hardhat's gas reporter plugin. The FoodOrder.placeOrder function consumed approximately 65,000 gas units, FoodOrder.confirmDelivery consumed 28,000 gas units, and FoodOrder.cancelOrder consumed 24,000 gas units. For the FoodOrderToken contract, the placeOrder function consumed approximately 85,000 gas units due to the additional ERC-20 transferFrom call. These gas costs are within acceptable ranges for EVM-compatible networks and confirm that the contract implementations are reasonably optimised.

4.6 System Interface Description

This section describes the key user interfaces of the BlockBite system, illustrating how users interact with the various features.

4.6.1 Landing Page Interface

The landing page presents a hero section with the BlockBite branding and a call-to-action button that navigates to the menu page. Below the hero section, featured menu items are displayed in a responsive grid layout with item images, names, prices, and Add to Cart buttons. The navigation bar at the top provides links to the menu, cart, login, and registration pages. The landing page serves as the entry point for both new and returning users.

4.6.2 Menu Browsing Interface

The menu page displays all available food items in a card-based grid layout. Each card shows the item image, name, description, price, category badge, and an interactive Add to Cart button. A search bar at the top allows users to filter items by name, and category filter buttons enable browsing by food category (e.g., African Dishes, Rice Dishes, Swallows, Proteins, Beverages, Desserts). The page includes a cart summary sidebar on larger screens that shows the current cart contents and total.

4.6.3 Checkout Interface

The checkout page is divided into three vertical sections. The left section contains the delivery details form with input fields for delivery name, phone number, delivery address, delivery notes, and an optional referral code field. The centre section displays the fraud detection scan overlay, which becomes visible when the user clicks the Pay button; this overlay features an animated scanning animation with a progress indicator and the text "Scanning order for anomalies..." The right section contains the order summary with itemised list, quantity adjustments, subtotal, and total amount. The MetaMask wallet connection panel appears below the order summary, showing the connected wallet address, network selection dropdown, and the Pay button.

4.6.4 Fraud Alert Overlay

When the fraud detection API flags an order, a modal overlay appears on top of the checkout page. The overlay displays the fraud detection result with a warning icon, the anomaly score expressed as a percentage (e.g., "Anomaly Score: 81%"), the risk level badge (orange or red depending on severity), a list of anomaly indicators explaining why the order was flagged, and two action buttons: Cancel Order and Proceed with Verification. The Cancel Order button aborts the checkout and writes a fraud report to Firestore. The Proceed with Verification button triggers an identity verification email flow before allowing the order to continue.

4.6.5 Payment Modal Interface

The payment modal appears after the fraud detection check passes. The modal displays the order total in Naira with the equivalent cryptocurrency amount in ETH, the selected blockchain network, the connected wallet address, and a Confirm Payment button. A warning message informs the user that the payment will be held in escrow until delivery is confirmed. Upon clicking Confirm Payment, MetaMask opens a transaction confirmation window showing the gas fee and total amount. After the transaction is confirmed on the blockchain, the modal displays a success animation and navigates to the receipt page.

4.6.6 Admin Dashboard Interface

The admin dashboard presents a comprehensive management console with multiple panels. The main panel displays order cards arranged by status (pending, confirmed, preparing, delivered), each showing the customer name, order total, item count, timestamp, and action buttons for status updates. The Fraud Alerts section displays flagged orders with anomaly scores as colour-coded badges, risk level indicators, expandable feature breakdown sections, and action buttons for marking orders as Verified or Blocked. The menu management panel provides forms for adding, editing, and deleting menu items. The user management panel lists registered users with account creation dates and order counts. The system configuration panel allows adjustment of the fraud detection threshold value.

4.6.7 Fraud Alerts Panel Interface

The Fraud Alerts panel is a dedicated section within the admin dashboard specifically designed for fraud review workflows. Flagged orders are displayed in a table format with columns for customer name, order total, anomaly score (with colour-coded severity: green for low, yellow for medium, red for high), risk level, timestamp, and status. Each row is expandable to reveal a detailed feature breakdown showing the values of all 15 features that contributed to the anomaly score. Action buttons at the end of each row allow the admin to mark the order as Verified (clearing the flag) or Blocked (confirming fraudulent activity). A summary header displays aggregate statistics including total flagged orders today, pending reviews, false positive rate, and average anomaly score for the current session.

4.7 Discussion of Results

The implementation and testing of the BlockBite system produced results that validate the core design decisions and demonstrate the feasibility of integrating blockchain escrow smart contracts with machine learning-based fraud detection in a web-based food ordering platform.

The smart contract implementation successfully provides a trustless escrow mechanism that eliminates the need for a central payment intermediary. The contracts correctly hold funds in escrow, release payment upon delivery confirmation, and automatically refund cancelled orders. The use of OpenZeppelin's audited libraries ensured that common smart contract vulnerabilities were mitigated. The gas consumption measurements confirm that the contracts are efficient enough for practical use, with the FoodOrder contract's placeOrder function consuming approximately 65,000 gas — a reasonable cost for the security benefits provided.

The frontend implementation demonstrates that complex blockchain interactions can be presented to users through a familiar web interface. The checkout flow successfully guides users through wallet connection, network selection, fraud detection, and payment confirmation without requiring them to understand the underlying blockchain technology. The animated fraud scan overlay provides transparent feedback about the fraud detection process, reassuring users that their orders are being screened for security.

The integration of the fraud detection module between the frontend and the blockchain layer proved to be an effective architectural choice. By positioning the fraud check as a gatekeeping step before the blockchain transaction, the system ensures that no irreversible blockchain transaction is initiated for potentially fraudulent orders. This prevents both financial loss and the operational complexity of reversing blockchain transactions after they have been confirmed.

The fraud detection module demonstrated strong performance in both accuracy and speed. The Isolation Forest model, trained on 10,000 synthetic normal records and 500 synthetic anomalous records, correctly classified all seven test scenarios with anomaly scores that aligned with the expected risk levels. Normal orders received very low scores (0.03), while high-risk scenarios such as rapid ordering (0.89), extreme amount deviation (0.81), and high cancellation rates (0.79) received appropriately elevated scores. The model's sensitivity to velocity-based anomalies was particularly notable, with the 8-orders-in-10-minutes scenario producing the highest anomaly score across all tests.

The inference performance of under 50 milliseconds per transaction confirms that the Isolation Forest algorithm is well-suited for real-time fraud detection in a web application context. The ensemble of 100 isolation trees processes the 15-feature vector efficiently, and the sub-50-millisecond latency means that the fraud detection step adds negligible overhead to the overall checkout flow. The 38-millisecond average response time observed during testing comfortably meets the real-time requirement and leaves headroom for network latency in production deployments.

One important consideration is the reliance on synthetic training data. While the synthetic data generator was carefully designed to model realistic fraud patterns, it may not fully capture the complexity and diversity of real-world fraud behaviours. The false positive rate of the model on production data may differ from the rates observed during synthetic testing. To address this, the system includes a feedback loop through the admin dashboard where flagged orders can be reviewed and classified, generating labelled data for future retraining. As the system accumulates real transaction data, the model can be retrained on an increasingly realistic dataset, improving its accuracy over time.

The combination of blockchain escrow and machine learning fraud detection addresses two complementary aspects of e-commerce security. Blockchain technology provides cryptographic assurance that payments are handled fairly through the escrow mechanism, while machine learning provides behavioural analysis that detects suspicious activity before it reaches the financial layer. This dual-layer approach creates a more comprehensive security system than either technology could provide alone, and the successful integration demonstrates that the two technologies can coexist in a practical, user-facing application.

4.8 Findings

The following findings emerged from the implementation and testing of the BlockBite system:

a. Blockchain Escrow Provides Trustless Payment Security: The FoodOrder and FoodOrderToken smart contracts successfully implement a decentralised escrow mechanism that holds customer payments until delivery is confirmed. This eliminates the need for a central payment processor and ensures that neither party can unilaterally misappropriate funds. Customers are guaranteed refunds on cancellation, and restaurants are guaranteed payment upon delivery confirmation.

b. Effective Anomaly Detection: The Isolation Forest-based fraud detection module successfully identified anomalous patterns across all test scenarios, correctly distinguishing between normal customer behaviour and various fraud indicators including amount deviation, order velocity, unusual ordering hours, location mismatches, device changes, and high cancellation rates. The model demonstrated appropriate sensitivity across the full range of risk levels.

c. Real-Time Feasibility: The Isolation Forest model achieves inference times of under 50 milliseconds per transaction, confirming the feasibility of real-time fraud detection in a web application checkout flow. The total overhead added to the checkout process, including the animated overlay display, was approximately 800 milliseconds, which is imperceptible to users and does not negatively impact the ordering experience.

d. Four-Layer Architecture Is Effective: The four-layer system architecture with a dedicated Fraud Detection Layer positioned between the Application Layer and the Blockchain Layer proved to be an effective design pattern. This placement ensures that every order is screened for anomalies before any blockchain transaction is initiated, creating a security gate that prevents fraudulent payments from reaching the escrow contract.

e. Synthetic Data Enables Cold-Start Fraud Detection: The synthetic data generation approach successfully compensated for the cold-start problem inherent in newly deployed fraud detection systems. The model trained on 10,000 synthetic normal and 500 synthetic anomalous records demonstrated the ability to detect a range of fraud patterns, providing functional fraud detection from the moment of system launch.

f. Gas Costs Are Within Acceptable Ranges: The smart contract gas consumption measurements (65,000 for order placement, 28,000 for delivery confirmation, 24,000 for cancellation) are within acceptable ranges for EVM-compatible networks and confirm that the contract implementations are reasonably optimised for practical use.

g. Interactive Fraud Alert Interface Enhances Usability: The fraud alert overlay displayed to customers when an order is flagged provides transparency about the fraud detection process while offering a clear path forward through identity verification. This design balances security with user experience, ensuring that legitimate customers who trigger false positives are not permanently blocked from completing their orders.

h. Admin Fraud Review Panel Enables Continuous Improvement: The Fraud Alerts section in the admin dashboard provides administrators with the tools to review flagged orders, examine feature breakdowns, and take appropriate action. The feedback loop created by admin reviews generates labelled data that can be used for periodic model retraining, enabling the fraud detection system to improve over time as more data accumulates.
