# TravelEarn React Native

This is the React Native / Expo conversion of the original Vite React app.

## Run

```bash
npm install
npm start
```

Then scan the Expo QR code with Expo Go or run on an Android/iOS simulator.

## Converted Features

- Native login/continue screen
- Dashboard with balance, earnings, distance, streak, referral, and recent activity
- Tracker with vehicle selection, route fields, live trip simulation, and rewards
- Travel history
- Tasks with ad countdown and daily check-in reward
- Wallet with bank/UPI withdrawal modal and validation
- Profile settings, theme/accent controls, notifications simulation, guide, and logout

The uploaded web source had `Tracker.tsx` duplicated from `Tasks.tsx` and `Login.tsx` duplicated from `History.tsx`; this native version restores those flows so the app is usable.
