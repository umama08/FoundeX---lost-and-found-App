# FoundeX - Lost and Found Platform

FoundeX is a modern, responsive web application designed to help university students and faculty easily report, find, and return lost items on campus. 

![FoundeX Platform](https://founde-x-lost-and-found-app.vercel.app/vite.svg)

## 🌐 Live Demo
The application is deployed and live at: **[founde-x-lost-and-found-app.vercel.app](https://founde-x-lost-and-found-app.vercel.app)**

## ✨ Key Features
- **Secure Authentication**: User sign-up, login, and Google OAuth powered by Supabase.
- **Real-time Reporting**: Instantly report lost or found items with photos, descriptions, and location tags.
- **Item Dashboard**: Manage your reported items, mark them as found, or delete them when resolved.
- **Direct Messaging**: Securely chat with the reporter of an item to arrange a meetup.
- **Responsive Design**: Fully optimized for both desktop and mobile devices.

## 🛠️ Technology Stack
- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+), Vite
- **Backend & Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth (Email/Password & Google OAuth)
- **Storage**: Supabase Storage Buckets
- **Deployment**: Vercel

## 🚀 Local Development Setup

To run this project locally on your machine:

1. **Clone the repository**
   ```bash
   git clone https://github.com/umama08/FoundeX---lost-and-found-App.git
   cd FoundeX---lost-and-found-App
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Variables**
   Create a `.env` file in the root directory and add your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```

## 📝 License
This project is created for educational and university purposes.
