# QuadPulse frontend

React + Vite interface for Campus Connect. It calls only `https://campus-connect-jfuf.onrender.com`.

## Run locally

Use Node.js 20.19 or newer:

```sh
npm install
npm run dev
```

Create a production build with `npm run build`; Vite writes it to `dist/`.

The UI has no sign-in or authorization flow. Enter a database `user_id` UUID to load registrations and create registrations. The user ID is stored in this browser only.
