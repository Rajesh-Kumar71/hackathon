# Book My Ticket – Authenticated Seat Booking

## Project Overview
This project is an extended version of the provided starter code for a simple movie seat booking system.

The original starter project already had:
- a seat layout UI
- a route to fetch all seats
- a route to book a seat

My task was to extend the existing codebase without breaking the starter flow and add:
- user registration
- user login
- token-based authentication
- protected booking
- booking linked to the logged-in user
- duplicate seat booking prevention

The project keeps movie data simple and focuses mainly on **authentication** and **seat booking logic**, as required.

---

## Features
- User registration
- User login
- Token-based authentication
- Protected seat booking
- Only logged-in users can book seats
- Duplicate seat booking prevention
- Booking associated with the logged-in user
- Starter seat UI retained and extended with a minimal auth section

---

## Tech Stack
- **Frontend:** HTML, Tailwind CSS, Vanilla JavaScript
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **Authentication:** Custom token-based auth using Node `crypto`

---

## Project Flow

### 1. Page Load
When the app opens in the browser:
- the frontend requests all seats from the backend using `GET /seats`
- the backend fetches seat data from PostgreSQL
- the seat layout is rendered on the page

### 2. User Registration
A new user can register by entering:
- name
- email
- password

The frontend sends this data to:
- `POST /auth/register`

The backend:
- validates input
- hashes the password
- stores the user in the database
- generates an authentication token
- returns the user and token

The token is stored in `localStorage`.

### 3. User Login
An existing user can log in using:
- email
- password

The frontend sends this data to:
- `POST /auth/login`

The backend:
- finds the user by email
- verifies the hashed password
- creates a token
- returns the logged-in user and token

The token is stored in `localStorage`.

### 4. Protected Booking
When a logged-in user clicks an available seat:
- the frontend sends a booking request with the token in the `Authorization` header
- the backend checks the token using auth middleware
- only authenticated users are allowed to book seats

### 5. Booking Logic
The backend uses:
- a database transaction
- row locking with `FOR UPDATE`

This ensures:
- only one user can book a seat at a time
- duplicate seat booking is prevented safely

After successful booking:
- the seat is marked as booked
- the booking is associated with the logged-in user
- the frontend updates the seat visually

---

## Setup

### Prerequisites
Make sure these are installed on your system:
- Node.js
- npm
- PostgreSQL
- pgAdmin 4

---

## Database Setup

Create a PostgreSQL database named:

```sql
CREATE DATABASE sql_class_2_db;
```