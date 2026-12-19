 # WorkSphere – Employee Management System

A Full-Stack Employee Management System developed using the MERN Stack (MongoDB, Express.js, React.js, and Node.js) to simplify and manage employee-related activities through a centralized administration platform.

---

## 1. Project Overview

WorkSphere is a web-based Employee Management System designed to manage employee information and essential organizational operations.

The application provides an integrated platform for managing employees, attendance, leave requests, and payroll-related activities.

The main objective is to simplify employee management, improve data organization, and reduce manual administrative work.

## 2. Key Features

- Admin Login and Authentication
- JWT-Based Authentication (if implemented)
- Admin Dashboard
- Employee Management
- Employee Attendance Management
- Leave Management
- Payroll Management
- Payroll CSV Processing
- REST API Integration
- MongoDB Database Integration
- Input Validation
- Centralized Error Handling
- Responsive User Interface
- Demo Admin Account Management
- Add and Delete Demo Admin (restricted to the main Admin)

## 3. Technology Stack

### Frontend
- React.js
- JavaScript
- HTML5
- CSS3
- Vite

### Backend
- Node.js
- Express.js
- REST APIs

### Database
- MongoDB
- MongoDB Compass

### Authentication and Configuration
- JSON Web Token (JWT)
- dotenv for environment configuration

*Include these technologies only if they are actually used in the project. Add bcrypt or bcryptjs here only if the backend uses it for password hashing.*

### Testing Tools
- Jest
- Supertest
- Vitest

### Development Tools
- Visual Studio Code
- Code0 VS Code Extension
- Git and GitHub
- Postman
- MongoDB Compass

## 4. Application Architecture

WorkSphere follows a client-server architecture.

```text
                  USER
                    |
                    v
            React.js Frontend
                    |
                    v
                REST APIs
                    |
                    v
          Node.js + Express.js
                    |
                    v
               Controllers
                    |
                    v
                 Models
                    |
                    v
                MongoDB
```

### Architecture Components

- **Frontend:** Handles user interactions and displays application data.
- **Backend:** Processes requests and application logic.
- **Routes:** Define API endpoints.
- **Controllers:** Handle application operations.
- **Models:** Manage database structures and operations.
- **MongoDB:** Stores application data.

## 5. Project Structure

```text
Employee Management System/
│
├── client/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── server/
│   ├── controllers/
│   ├── routes/
│   ├── models/
│   ├── middleware/
│   ├── utils/
│   ├── tests/
│   └── package.json
│
├── screenshots/
│   ├── Login.png
│   ├── Admin.png
│   ├── Employee.png
│   ├── Attendance.png
│   ├── Payroll.png
│   ├── Leave.png
│   ├── DemoAdminManagement.png
│   │
│   └── code0/
│       ├── activity1/
│       │   ├── img1.png
│       │   └── img3.png
│       │
│       ├── activity2/
│       │   ├── img5.png
│       │   └── img7.png
│       │
│       ├── activity3/
│       │   ├── img9.png
│       │   └── img11.png
│       │
│       ├── activity4/
│       │   ├── img14.png
│       │   └── img16.png
│       │
│       └── activity5/
│           ├── img18.png
│           └── img20.png
│
└── README.md
```

*Note: The project structure and screenshot filenames above must match the actual repository. Add DemoAdminManagement.png only after saving that screenshot in the specified location.*

## 6. Installation and Setup

Follow the steps below to set up and run the WorkSphere Employee Management System locally.

### 6.1 Prerequisites

Install the following software:

- Node.js
- npm
- MongoDB Community Server or MongoDB Atlas
- MongoDB Compass (optional)
- Git
- Visual Studio Code

### 6.2 Clone the Repository

```bash
git clone (https://github.com/rkwandhekar1109-pixel/WorkSphere-Employee-Management-System)
```

### 6.3 Navigate to the Project Folder

```bash
cd "Employee Management System"
```

### 6.4 Install Backend Dependencies

```bash
cd server
npm install
```

### 6.5 Configure Environment Variables

Create a `.env` file inside the `server` directory.

Configure the environment variables required by the backend application.

Example of commonly used environment variable names:

```env
PORT=YOUR_BACKEND_PORT
MONGO_URI=YOUR_MONGODB_CONNECTION_STRING
JWT_SECRET=YOUR_SECURE_JWT_SECRET
```

**Important:**

- The variable names above are examples. Use the exact names expected by the existing backend source code.
- Add other required variables if the application uses email services or additional integrations.
- Never upload `.env` files, database passwords, JWT secrets, API keys, or email passwords to GitHub.
- Use strong and unique secrets.

### 6.6 MongoDB Database Setup

WorkSphere uses MongoDB to store application data.

**Option 1: Local MongoDB**

1. Install MongoDB Community Server.
2. Start the MongoDB service.
3. Open MongoDB Compass if you want to view database records.
4. Connect using the configured local MongoDB connection string.

Example:

```text
mongodb://127.0.0.1:27017
```

5. Configure the database connection string in the backend `.env` file.
6. Start the backend and verify that the MongoDB connection is successful.

**Option 2: MongoDB Atlas**

1. Create a MongoDB Atlas account.
2. Create a database cluster.
3. Create a database user.
4. Configure network access.
5. Copy the database connection string.
6. Add the connection string to the backend environment configuration.

**MongoDB Compass:**

MongoDB Compass can be used to view databases, collections, documents, and stored application records.

The database name and connection configuration should match the actual backend implementation.

### 6.7 JWT Authentication Configuration

WorkSphere uses JWT authentication to secure authorized access to the application, if enabled in the current backend implementation.

The general authentication workflow is:

1. Admin submits login credentials.
2. Backend validates the credentials.
3. A JWT is generated after successful authentication.
4. The frontend uses the token when accessing protected API endpoints.
5. Backend authentication middleware verifies the token.
6. Unauthorized requests are rejected.

Configure the JWT secret in the backend environment variables using the exact variable name expected by the application.

**Security Notes:**

- Use a strong and unique JWT secret.
- Never expose JWT secrets.
- Do not store sensitive credentials in frontend source code.
- Do not upload `.env` files to GitHub.

### 6.8 Start the Backend Server

From the `server` directory, run:

```bash
npm start
```

The backend server starts using the configured port.

### 6.9 Install Frontend Dependencies

Open another terminal from the project root:

```bash
cd client
npm install
```

### 6.10 Start the Frontend Application

```bash
npm run dev
```

Open the frontend URL displayed in the terminal.

### 6.11 Verify the Application

After starting both servers, verify:

- Frontend application loads successfully.
- Backend server is running.
- MongoDB connection is successful.
- Admin login works correctly.
- Dashboard data loads successfully.
- Protected API endpoints require valid authentication.
- Employee, attendance, leave, and payroll features work correctly.

**Note:** Verify all commands against the actual scripts in `client/package.json` and `server/package.json`.

## 7. Admin Demo Login

The application provides Admin login access to the management dashboard.

| Field | Details |
|---|---|
| Role | Admin |
| Email | demo.admin@worksphere.com |
| Password | WorkSphere@Demo123 |

*Publish these credentials only if they match the created Demo Admin account and login has been successfully verified. This is a public demonstration account, not a production account.*

### Demo Admin Management

The original/main Admin can manage the Demo Admin account through the Admin Dashboard.

- Create a Demo Admin account.
- Delete the Demo Admin account.
- View the Demo Admin account status.
- Protect the original/main Admin account from deletion.

Only document these capabilities if the implemented backend and frontend have been tested successfully.

## 8. Application Screenshots

### 8.1 Login Page

![Login Page](screenshots/Login.png)

### 8.2 Admin Dashboard

![Admin Dashboard](screenshots/Admin.png)

### 8.3 Employee Management

![Employee Management](screenshots/Employee.png)

### 8.4 Attendance Management

![Attendance Management](screenshots/Attendance.png)

### 8.5 Payroll Management

![Payroll Management](screenshots/Payroll.png)

### 8.6 Leave Management

![Leave Management](screenshots/Leave.png)

### 8.7 Demo Admin Management

![Demo Admin Management](screenshots/DemoAdminManagement.png)

*Add the Demo Admin screenshot only after saving the actual image at this path.*

---

## 9. AI Development Experience – Code0

**AI Development Tool:** Code0 VS Code Extension

Code0 was used as an AI-assisted development tool during selected development, debugging, code review, and testing activities.

It helped in understanding the existing codebase, reviewing implementation logic, identifying potential issues, improving test validation, and analyzing application behavior.

All AI-generated suggestions were reviewed against the actual source code and available test results.

### Development Activity 1: QA Testing Coverage Analysis

**Task:** Analyze the existing testing coverage of the Employee Management System.

**How Code0 Helped:**
- Reviewed available backend test cases.
- Identified application modules requiring additional testing.
- Highlighted potential testing gaps.

**Independent Verification:**

Reviewed the actual test files and compared existing test coverage with application modules.

**Final Outcome:**

Prepared a structured QA testing coverage analysis.

**Code0 Evidence:**

![Code0 Activity 1 - Screenshot 1](screenshots/code0/activity1/img1.png)

![Code0 Activity 1 - Screenshot 2](screenshots/code0/activity1/img3.png)

### Development Activity 2: Source Code Verification

**Task:** Verify the implementation of important application features.

**How Code0 Helped:**
- Identified relevant controller and validation files.
- Reviewed API routes and implementation logic.
- Helped map application features to source code.

**Independent Verification:**

Inspected the actual source files and verified relevant functions, routes, and implementation details.

**Final Outcome:**

Prepared a source code verification report.

**Code0 Evidence:**

![Code0 Activity 2 - Screenshot 1](screenshots/code0/activity2/img5.png)

![Code0 Activity 2 - Screenshot 2](screenshots/code0/activity2/img7.png)

### Development Activity 3: API Error Handling and Test Validation

**Task:** Review API error handling and test validation.

**How Code0 Helped:**
- Reviewed API error handling tests.
- Assisted in checking validation error responses.
- Helped review test assertions and status codes.

**Independent Verification:**

Checked the ApiError constructor, test assertions, and environment variable restoration.

**Final Outcome:**

Prepared corrected test assertions without modifying the middleware implementation.

**Code0 Evidence:**

![Code0 Activity 3 - Screenshot 1](screenshots/code0/activity3/img9.png)

![Code0 Activity 3 - Screenshot 2](screenshots/code0/activity3/img11.png)

### Development Activity 4: Payroll CSV Streaming and Backpressure

**Task:** Verify payroll CSV streaming, backpressure, and client disconnect handling.

**How Code0 Helped:**
- Assisted in reviewing CSV streaming logic.
- Identified important backpressure scenarios.
- Reviewed client disconnect handling.

**Independent Verification:**

Reviewed the payroll controller implementation and relevant test scenarios.

**Final Outcome:**

Performed a focused review of payroll CSV streaming behavior and potential edge cases.

**Code0 Evidence:**

![Code0 Activity 4 - Screenshot 1](screenshots/code0/activity4/img14.png)

![Code0 Activity 4 - Screenshot 2](screenshots/code0/activity4/img16.png)

### Development Activity 5: Implementation and Build Verification

**Task:** Review implementation changes and verify application test and build results.

**How Code0 Helped:**
- Reviewed implementation changes.
- Assisted in checking backend Jest tests.
- Assisted in checking frontend Vitest tests.
- Reviewed potential remaining limitations.

**Independent Verification:**

Reviewed the actual test and build outputs and inspected relevant source code.

**Final Outcome:**

Prepared an implementation verification summary and identified remaining risks requiring attention.

**Code0 Evidence:**

![Code0 Activity 5 - Screenshot 1](screenshots/code0/activity5/img18.png)

![Code0 Activity 5 - Screenshot 2](screenshots/code0/activity5/img20.png)

---

## 10. Testing

Testing activities focused on verifying important application workflows and backend functionality.

### Backend Testing

- API endpoint testing.
- Request and response validation.
- Error handling verification.
- Payroll CSV processing scenarios.
- Database operation checks.
- Authentication and authorization checks, if covered by tests.
- Demo Admin creation and deletion tests, if implemented and tested.

### Frontend Testing

- Component testing.
- UI functionality checks.
- Frontend and backend integration checks.
- Demo Admin management interface checks, if implemented and tested.

### Testing Tools

- Jest
- Supertest
- Vitest

### Test Execution Results

Update this section using the actual final test and build output.

| Test / Build | Result |
|---|---|
| Backend Jest Tests | UPDATE WITH ACTUAL RESULT |
| Frontend Vitest Tests | UPDATE WITH ACTUAL RESULT |
| Frontend Production Build | UPDATE WITH ACTUAL RESULT |
| Backend API Verification | UPDATE WITH ACTUAL RESULT |
| MongoDB Connection | UPDATE WITH ACTUAL RESULT |

Do not mark tests as passed unless they have completed successfully.

## 11. Known Limitations

- Application functionality depends on backend and MongoDB availability.
- Additional edge-case testing may be required for certain operations.
- Production deployment requires appropriate environment configuration.
- Demo access depends on the availability of the configured Demo Admin account.

*Review these limitations against the final implementation and remove anything that does not apply.*

## 12. Future Enhancements

- Advanced reporting and analytics.
- Improved payroll automation.
- Additional security enhancements.
- More comprehensive automated testing.
- Cloud deployment and monitoring.

## 13. Author

**Name:** Ramkrushna Vikram Wandhekar

**Project:** WorkSphere – Employee Management System

**GitHub:** https://github.com/rkwandhekar1109-pixel

**LinkedIn:** https://www.linkedin.com/in/krushna-wandhekar-086a782a0

**GitHub Repository:**  https://github.com/rkwandhekar1109-pixel/WorkSphere-Employee-Management-System

---

## 14. Acknowledgement

This project was developed as part of the Software Developer Intern practical assessment for Frigga Cloud.

The Code0 VS Code Extension was used as an AI-assisted development tool during selected development, debugging, code review, and testing activities.

The implementation was reviewed and validated against the actual project code and available test results.

Thank you for reviewing WorkSphere!
