Implement the following plan:

  # Feature 1: Project Setup & Auth - Implementation Plan

  ## Overview
  Initialize the Travel-Reel Expo project with TypeScript, set up Supabase authentication (email/password + Google OAuth), create the profiles table with RLS, and implement
  basic auth screens.

  ---

  ## Credentials (stored in .env)
  ```
  EXPO_PUBLIC_SUPABASE_URL=https://kvhpipvfazcoihmjfryq.supabase.co
  EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2aHBpcHZmYXpjb2lobWpmcnlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkyODk5MDgsI
  mV4cCI6MjA4NDg2NTkwOH0.uOeZ7RbyIHe_aLtoRia67OU3aeKS4BRfxlsaM8zGAAo
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=51256323528-gd0n18b0m19lgarsisl587mukr0vetm1.apps.googleusercontent.com
  EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=51256323528-oi754j9ermels1r2uuqo46l89hgq8scr.apps.googleusercontent.com
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=51256323528-hkbcqdevpa8iq1aa2bqces398inf7jl5.apps.googleusercontent.com
  ```

  ---

  ## Implementation Steps

  ### Step 1: Initialize Expo Project
  ```bash
  npx create-expo-app@latest travel-reel --template blank-typescript
  cd travel-reel
  ```

  ### Step 2: Install Dependencies
  ```bash
  # Core dependencies
  npx expo install expo-router expo-linking expo-constants expo-status-bar

  # Supabase
  npm install @supabase/supabase-js

  # Async storage for session persistence
  npx expo install @react-native-async-storage/async-storage

  # Google Sign-In
  npx expo install expo-auth-session expo-crypto expo-web-browser

  # Testing
  npm install --save-dev jest @testing-library/react-native @testing-library/jest-native jest-expo @types/jest
  ```

  ### Step 3: Project Structure
  ```
  travel-reel/
  ├── app/
  │   ├── (auth)/
  │   │   ├── _layout.tsx          # Auth stack layout
  │   │   ├── login.tsx            # Login screen
  │   │   └── signup.tsx           # Signup screen
  │   ├── (tabs)/
  │   │   ├── _layout.tsx          # Tab navigation layout
  │   │   ├── index.tsx            # Home tab (trips list - placeholder)
  │   │   └── profile.tsx          # Profile tab
  │   ├── _layout.tsx              # Root layout (auth check)
  │   └── index.tsx                # Entry redirect
  ├── components/
  │   └── common/
  │       ├── Button.tsx           # Reusable button
  │       └── Input.tsx            # Reusable text input
  ├── services/
  │   └── supabase.ts              # Supabase client
  ├── hooks/
  │   └── useAuth.ts               # Auth state hook
  ├── types/
  │   └── database.types.ts        # Database type definitions
  ├── constants/
  │   └── theme.ts                 # Colors, spacing, typography
  ├── __tests__/
  │   ├── useAuth.test.ts          # Auth hook tests
  │   └── auth-flow.test.tsx       # Auth flow tests
  ├── .env                         # Environment variables (git ignored)
  ├── .env.example                 # Example env file (committed)
  └── .gitignore                   # Updated to ignore .env
  ```

  ### Step 4: Database Setup (Supabase Dashboard)
  Create the `profiles` table with this SQL:

  ```sql
  -- Create subscription_tier enum
  CREATE TYPE subscription_tier AS ENUM ('free', 'premium');

  -- Create profiles table
  CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR NOT NULL,
  display_name VARCHAR,
  google_id VARCHAR,
  reels_processed_this_month INT DEFAULT 0,
  subscription_tier subscription_tier DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
  );

  -- Enable RLS
  ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

  -- RLS Policies
  -- Users can read their own profile
  CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

  -- Users can update their own profile
  CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

  -- Users can insert their own profile (on signup)
  CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

  -- Create trigger to auto-create profile on signup
  CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS TRIGGER AS $$
  BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
  END;
  $$ LANGUAGE plpgsql SECURITY DEFINER;

  CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

  -- Create updated_at trigger
  CREATE OR REPLACE FUNCTION public.handle_updated_at()
  RETURNS TRIGGER AS $$
  BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
  ```

  ### Step 5: Supabase Dashboard Configuration
  1. **Enable Google OAuth provider**:
  - Go to Authentication > Providers > Google
  - Enable Google provider
  - Add Web Client ID: `51256323528-hkbcqdevpa8iq1aa2bqces398inf7jl5.apps.googleusercontent.com`
  - Add Client Secret (user needs to provide from Google Cloud Console)

  2. **Configure redirect URLs**:
  - Add to allowed redirect URLs: `exp://localhost:8081` (for Expo Go development)
  - Add: `travelreel://auth/callback` (for production)

  ---

  ## Key Files to Create

  ### 1. `services/supabase.ts`
  - Initialize Supabase client with AsyncStorage for session persistence
  - Export typed client

  ### 2. `hooks/useAuth.ts`
  - Manage auth state (user, session, loading)
  - Provide signUp, signIn, signOut, signInWithGoogle functions
  - Listen to auth state changes
  - Auto-fetch user profile

  ### 3. `app/_layout.tsx`
  - Root layout with auth state check
  - Redirect to (auth) if not logged in
  - Redirect to (tabs) if logged in

  ### 4. `app/(auth)/login.tsx`
  - Email/password input fields
  - Login button
  - Google Sign-In button
  - Link to signup

  ### 5. `app/(auth)/signup.tsx`
  - Email/password input fields
  - Signup button
  - Google Sign-In button
  - Link to login

  ### 6. `app/(tabs)/profile.tsx`
  - Display user email
  - Display display_name if set
  - Logout button

  ---

  ## Testing Strategy

  ### Unit Tests
  1. **useAuth hook tests** (`__tests__/useAuth.test.ts`)
  - Test signUp creates user
  - Test signIn authenticates user
  - Test signOut clears session
  - Test session persistence

  2. **Auth flow tests** (`__tests__/auth-flow.test.tsx`)
  - Test login screen renders
  - Test signup screen renders
  - Test navigation between screens

  ---

  ## Verification Checklist
  After implementation, manually test:
  - [ ] App launches without errors
  - [ ] Can navigate to signup screen
  - [ ] Can sign up with email/password
  - [ ] Profile is auto-created in database
  - [ ] Can logout
  - [ ] Can login with same credentials
  - [ ] Session persists after app restart
  - [ ] Can sign in with Google
  - [ ] Profile screen shows user email
  - [ ] RLS prevents accessing other users' profiles
  - [ ] Jest tests pass

  ---

  ## Notes
  - Mixpanel deferred to later feature
  - Only profiles table created (other tables in later features)
  - Using Expo Router for file-based navigation
  - Using expo-auth-session for Google OAuth (works with Expo Go)