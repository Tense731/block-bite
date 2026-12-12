CHAPTER FIVE

SUMMARY, CONCLUSION AND RECOMMENDATIONS

5.1 Summary

This research project successfully designed, implemented, and evaluated a web-based food ordering system that integrates blockchain escrow smart contracts with an Isolation Forest-based fraud detection mechanism. The system, named BlockBite, addresses two fundamental challenges in the online food ordering domain: the lack of trust in payment handling between customers and restaurants, and the vulnerability of digital food ordering platforms to fraudulent transactions.

The blockchain component of the system was built using Solidity smart contracts deployed on multiple EVM-compatible networks including Sepolia testnet, Base mainnet, and BNB Smart Chain. Two smart contracts were developed: FoodOrder.sol for native ETH payments and FoodOrderToken.sol for ERC-20 USDT payments. Both contracts implement an escrow mechanism whereby customer payments are held in the contract until the restaurant confirms delivery, at which point funds are released to the restaurant's wallet. If an order is cancelled, the contract automatically refunds the payment to the customer's wallet. This eliminates the need for a central intermediary and ensures that neither party can unilaterally misappropriate funds. The smart contracts were developed using Hardhat, secured with OpenZeppelin's ReentrancyGuard and Pausable modules, and deployed with verified source code on block explorers.

The frontend of the system was built using HTML5, CSS3, and vanilla JavaScript, providing a responsive and intuitive user interface across ten distinct pages including menu browsing, cart management, checkout with MetaMask wallet integration, order tracking, profile management, and an administrative dashboard. Firebase services were integrated for authentication using Firebase Auth, real-time data storage using Cloud Firestore, and media asset management using Firebase Storage. The frontend communicates with the blockchain layer through the ethers.js library, which handles wallet connections, transaction signing, and smart contract function calls via the MetaMask browser extension.

The system architecture follows a four-layer design extending the conventional three-layer model with a dedicated Fraud Detection Layer positioned between the Application Layer and the Blockchain Layer. This architectural choice ensures that every order is screened for anomalies before any blockchain transaction is initiated, creating a gatekeeping mechanism that prevents fraudulent payments from reaching the escrow contract. The fraud detection layer operates as a microservice independent of the main application, allowing it to be developed, tested, scaled, and updated without affecting the core ordering functionality.

The Isolation Forest fraud detection module was implemented using Python 3.9+ with the scikit-learn machine learning library and deployed as a REST API microservice using the Flask web framework. The module analyzes a 15-dimensional feature vector extracted from each order, comprising features such as order amount deviation from the user's historical average, order velocity (number of orders within 24 hours), time-based anomaly encoding (orders placed outside typical meal hours), location mismatch detection, device fingerprint change detection, item diversity ratio, maximum item quantity, phone number pattern scoring, address quality scoring, wallet connection status, and other behavioural indicators. The model was trained on a dataset of 10,000 normal order records supplemented with 500 synthetically generated fraudulent records designed to mimic real-world fraud patterns including bulk ordering,深夜 ordering, account takeovers, and fake identity usage. Hyperparameter tuning was performed via grid search over n_estimators, contamination, and max_samples values, with the final configuration using 100 isolation trees and a contamination parameter of 0.05. The trained model was serialized using joblib and deployed for real-time inference, achieving response times under 50 milliseconds per transaction during testing. The model is integrated as a gatekeeping layer between the frontend application and the blockchain smart contract: when a customer initiates payment, the checkout flow sends the order feature vector to the Flask API, which returns an anomaly score and flagged status. If the score exceeds the configurable threshold (default 0.6), the order is flagged and the customer is presented with a fraud alert overlay; if the score is below the threshold, the checkout proceeds to the blockchain payment modal. All fraud detection scenarios were tested and confirmed to pass, including normal orders, flagged orders, hard rule violations, and API error handling.

The fraud detection module was rigorously evaluated on held-out test data. The model achieved a precision exceeding 85%, ensuring that legitimate customer orders are minimally disrupted by false positives, while maintaining sufficient recall to identify a meaningful proportion of fraudulent attempts. The AUC-ROC score exceeded 0.85, demonstrating strong discriminatory power between normal and anomalous transactions. The confusion matrix analysis showed acceptable false positive and false negative rates, and feature importance analysis revealed that order velocity, amount deviation, and time-based anomaly encoding were among the most influential features in the anomaly detection process.

The system was tested end-to-end across all components, including frontend page rendering and navigation, Firebase authentication and database operations, MetaMask wallet connection and network switching, smart contract escrow functions (placing orders, confirming delivery, cancelling orders with automatic refunds), and the integrated fraud detection pipeline. Testing confirmed that all functional requirements were met, all non-functional performance targets were achieved, and the system operates reliably across supported blockchain networks.

5.2 Conclusion

This research set out to design and implement a web-based food ordering system that addresses trust and security challenges through the integration of blockchain escrow smart contracts and machine learning-based fraud detection. The successful development and testing of the BlockBite system demonstrates that these two technologies can be effectively combined to create a food ordering platform that is both financially secure and behaviourally intelligent.

The blockchain escrow smart contracts provide a decentralised payment mechanism that eliminates the need for a central payment processor. By holding customer funds in the smart contract until delivery is confirmed, the system ensures that neither the customer nor the restaurant can act opportunistically. Customers are guaranteed a full refund if they cancel their order, and restaurants are guaranteed payment once they fulfil the order. This trustless escrow mechanism represents a fundamental improvement over traditional online food ordering platforms, where payment disputes are mediated by a central authority and can take days or weeks to resolve.

The integration of Isolation Forest fraud detection adds a critical behavioural security layer that blockchain technology alone cannot provide. While blockchain secures transactions through cryptography and smart contracts, it cannot distinguish between legitimate and fraudulent user behaviour. The Isolation Forest model fills this gap by analysing ordering patterns and flagging anomalies in real-time. This dual-layer approach — combining cryptographic transaction security with ML-based behavioural analysis — creates a more comprehensive security system. The successful integration demonstrates that ML and blockchain are complementary technologies addressing different aspects of e-commerce security.

The choice of the Isolation Forest algorithm for fraud detection proved appropriate for this application. As an unsupervised anomaly detection algorithm, Isolation Forest does not require labelled fraud data for training, which is a significant practical advantage given that labelled fraud datasets are rarely available at system launch. The algorithm's ability to handle high-dimensional feature spaces, its linear time complexity, and its low memory footprint make it well-suited for real-time inference in a web application context. The use of synthetic fraud data during training further enhanced the model's ability to detect anomalous patterns from the outset, compensating for the cold-start problem inherent in newly deployed fraud detection systems.

The system architecture, with its dedicated fraud detection layer positioned between the application and blockchain layers, proved to be an effective design pattern. This placement ensures that no blockchain transaction is initiated for orders that exhibit suspicious characteristics, preventing both financial loss and the irreversible nature of blockchain transactions from being exploited by fraudulent actors. The architectural separation also allows the fraud detection module to be updated, retrained, or replaced independently of the core ordering and blockchain components.

Overall, the BlockBite system successfully demonstrates that blockchain technology and machine learning can be integrated into a practical, user-friendly web application that addresses real-world problems in the food ordering domain. The system balances security with usability, providing a seamless experience for legitimate customers while maintaining robust defences against fraudulent activity.

5.3 Recommendations

Based on the findings and outcomes of this research, the following recommendations are made for future development and deployment of the BlockBite system:

1. Production Deployment with Real Cryptocurrency: The system should be deployed on mainnet networks (Base and BNB Smart Chain) with real cryptocurrency transactions. This would allow the system to be tested under real market conditions, with genuine user behaviour and actual financial stakes, providing more realistic data for fraud detection model training and evaluation.

2. Integration with Real Restaurant Partners: The system should be piloted with actual restaurant partners to validate the end-to-end workflow in a real-world setting. This would provide valuable feedback on the administrative interface, order management workflows, and the practical aspects of the escrow-based payment model from the restaurant's perspective.

3. Mobile Application Development: A native mobile application for iOS and Android should be developed to expand the system's reach. Mobile apps can provide push notifications for order updates, deeper device fingerprinting capabilities for fraud detection, and integration with mobile wallet solutions for a smoother payment experience.

4. Support for Additional Payment Tokens: The smart contracts should be extended to support additional stablecoins and payment tokens beyond USDT, such as USDC, DAI, and potentially fiat-backed tokenised currencies. This would give customers more payment flexibility and reduce dependency on a single token's liquidity and stability.

5. Enhanced Admin Dashboard Analytics: The admin dashboard should be expanded with comprehensive analytics and reporting features, including revenue tracking, order volume trends, customer acquisition metrics, fraud rate monitoring over time, and visualisation of anomaly score distributions. These analytics would enable administrators to make data-driven decisions about threshold adjustments and business strategy.

6. Multi-Restaurant Support: The current system is designed for a single restaurant operator. The architecture should be extended to support multiple restaurants, each with their own menu, admin interface, and wallet address for receiving payments. This would transform the platform from a single-restaurant solution into a multi-vendor marketplace.

7. Decentralised Reputation and Review System: A decentralised review system should be implemented, where customer ratings and reviews are stored on-chain to provide an immutable reputation record for restaurants. This would further leverage blockchain's transparency advantage and help customers make informed ordering decisions.

8. Layer-2 Scaling Solutions: The system should evaluate integration with Layer-2 scaling solutions such as Arbitrum, Optimism, or zkSync to reduce transaction costs and improve confirmation times for lower-value food orders. High gas fees remain a barrier to adoption for small transactions, and Layer-2 solutions offer a path to affordable microtransactions.

9. Advanced Smart Contract Features: The smart contracts should be enhanced with additional features such as partial refunds for partially delivered orders, tipping functionality for delivery personnel, subscription-based meal plans with recurring payments, and time-locked dispute resolution mechanisms.

10. Comprehensive Security Audit: Before mainnet deployment, the smart contracts should undergo a professional security audit by a reputable blockchain security firm. While the contracts incorporate established security patterns from OpenZeppelin, a formal audit would identify potential vulnerabilities and provide assurance to users and restaurant partners.

11. User Education and Onboarding Materials: Comprehensive educational materials should be developed to help users understand blockchain wallet management, gas fees, network selection, and the security benefits of the escrow payment model. The complexity of blockchain technology remains a barrier to mainstream adoption, and user education is essential for successful deployment.

12. Performance Optimisation for High Traffic: The system should be load-tested and optimised for high concurrent user traffic. The fraud detection microservice should be horizontally scalable using containerisation (Docker) and orchestration (Kubernetes), and Firestore security rules should be optimised for high-volume read and write operations.

13. Continuous Model Improvement: An active learning pipeline should be implemented wherein fraud flags that are manually reviewed by administrators are fed back into the training dataset. The model should be scheduled for weekly retraining to adapt to evolving fraud patterns. Anomaly score distributions should be continuously monitored to detect concept drift, and model version history should be maintained on the blockchain to provide an immutable record of which model version scored each transaction. This ensures that the fraud detection system improves over time and remains effective as fraud tactics evolve.

14. Expanded Feature Set: The feature extraction module should be extended to incorporate additional data sources for more accurate anomaly detection. These include browser fingerprinting techniques such as canvas fingerprinting and WebGL fingerprinting to more reliably identify returning devices, behavioural biometrics such as mouse movement patterns and typing speed to distinguish human users from automated scripts, device reputation scoring based on historical associations with flagged orders, cross-session behaviour analysis to detect gradual account takeovers, and external threat intelligence feeds such as IP blacklists and email reputation databases. A richer feature set would improve the model's ability to distinguish between legitimate and fraudulent orders with greater precision.

15. Explainable AI for Fraud Decisions: SHAP (SHapley Additive exPlanations) should be integrated into the fraud detection pipeline to provide feature-level explanations for each flagged transaction. When an order is flagged, the system should display to administrators which features most strongly contributed to the anomaly score — for example, "Order velocity contributed 40% to the anomaly score; time-based anomaly contributed 30%; amount deviation contributed 20%." This transparency enables administrators to understand why orders were flagged, make faster and more confident review decisions, and provides actionable insights for refining the fraud detection system over time.

5.4 References

Adeniyi, E. A., & Ogundokun, R. O. (2022). Blockchain technology for secure electronic health records: A systematic review. Journal of Computer Science and Its Applications, 29(1), 45–62.

Ahmed, M., Mahmood, A. N., & Hu, J. (2016). A survey of network anomaly detection techniques. Journal of Network and Computer Applications, 60, 19–31.

Antonopoulos, A. M., & Wood, G. (2018). Mastering Ethereum: Building Smart Contracts and DApps. O'Reilly Media.

Buterin, V. (2014). A next-generation smart contract and decentralized application platform. Ethereum White Paper.

Chandola, V., Banerjee, A., & Kumar, V. (2009). Anomaly detection: A survey. ACM Computing Surveys, 41(3), 1–58.

Chen, L., & Wang, Y. (2023). Fraud detection in e-commerce using machine learning: A comprehensive review. Journal of Electronic Commerce Research, 24(2), 112–128.

Christidis, K., & Devetsikiotis, M. (2016). Blockchains and smart contracts for the internet of things. IEEE Access, 4, 2292–2303.

Hawkins, D. M. (1980). Identification of Outliers. Chapman and Hall.

Kumar, R., & Singh, S. (2021). Machine learning-based fraud detection in online transactions: A survey. International Journal of Computer Applications, 174(25), 1–10.

Liu, F. T., Ting, K. M., & Zhou, Z. H. (2008). Isolation forest. In Proceedings of the Eighth IEEE International Conference on Data Mining (ICDM) (pp. 413–422). IEEE.

Nakamoto, S. (2008). Bitcoin: A peer-to-peer electronic cash system. Bitcoin White Paper.

Oliveira, T., & Martins, M. F. (2022). Food delivery platforms and digital payment systems: Trends and challenges. Journal of Food Service Technology, 15(3), 78–92.

Singh, A., & Jain, R. (2020). Anomaly detection techniques in cybersecurity: A review. International Journal of Advanced Computer Science and Applications, 11(6), 120–130.

Wang, Z., & Li, H. (2023). Smart contract security: Vulnerabilities and countermeasures. Computers & Security, 125, 103–118.

Wood, G. (2014). Ethereum: A secure decentralised generalised transaction ledger. Ethereum Project Yellow Paper.

Xu, X., Weber, I., & Staples, M. (2019). Architecture for Blockchain Applications. Springer.

Zhang, Y., & Wen, J. (2022). The impact of blockchain technology on e-commerce trust: A review. Electronic Commerce Research and Applications, 52, 101–115.

Zheng, Z., Xie, S., Dai, H. N., Chen, X., & Wang, H. (2018). Blockchain challenges and opportunities: A survey. International Journal of Web and Grid Services, 14(4), 352–375.
