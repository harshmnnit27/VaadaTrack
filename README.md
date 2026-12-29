# VaadaTrack

[Explore VaadaTrack](https://vaada-track-ten.vercel.app/) · [User and admin guide](docs/guide.md) · [Deployment](ops/README.md)

Track Indian election promises, compare parties and explore state-level trends. Ask AI about a manifesto and check the cited excerpts against the source.

## Run locally

Use Node.js 22 and MongoDB. Install dependencies from the repository root.

```sh
npm ci
npm ci --prefix backend
npm ci --prefix frontend
```

Create `backend/.env` from [the example](backend/.env.example). Set `MONGODB_URI`, `JWT_SECRET` and `GROQ_API_KEY`. Registration and password recovery require a verified sender and Brevo or SMTP credentials.

Run `npm run dev` and open [localhost:3000](http://localhost:3000). The API runs on port 8000.

## Checks

```sh
npm test --prefix backend
npm test --prefix frontend -- --watchAll=false --runInBand
npm run check:live
```

MIT License
