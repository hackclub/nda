# nda

[![NDAs tracked](https://img.shields.io/endpoint?url=https%3A%2F%2Fnda.hackclub.com%2Fapi%2Fv1%2Fbadges%2Fndas)](https://nda.hackclub.com)
[![API requests in the last 7 days](https://img.shields.io/endpoint?url=https%3A%2F%2Fnda.hackclub.com%2Fapi%2Fv1%2Fbadges%2Frequests)](https://nda.hackclub.com/api/v1/docs)

a proper nda system for Hack Clubbers, with a public API for checking if a user has signed the nda. this carries all the same legal weight as the previous nda, but is more privacy-conscious, easier to use, less prone to random bugs, and 1000x more open source.

## the stack

- ruby (3.4.13) on rails 8.1 baby!
- [docker hardened images](https://docs.docker.com/dhi/)
- postgresql 18
- vite with bun
- [SpaceXAI Speech to Text](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text) with zero data retention
- cloudflare r2 thats encrypted with SSE-C
- swag

## local dev

copy the `.env.example` to `.env` and fill in the Hack Club Auth and xAI credentials. in Hack Club Auth, register this callback:

```text
http://localhost:3000/auth/hack_club/callback
```

then start the rails, vite, and postgresql 18 services:

```sh
docker compose up --build
```

visit `http://localhost:3000`. anylocal uploads are stored in the `uploads` docker volume.

## admin

u can set `ADMIN_SLACK_IDS` to a comma-separated list of Slack IDs to seed them. the dash at `/admin` shows fun tools for you to keep the system running smoothly. pledge recordings that fail the content check are saved as rejected attempts; admins can review and force approve an attempt with an audit reason, or the signer can discard it and retry

## public api

you can pull someones nda status via this endpoint:

```http
GET /api/v1/nda_status/U0123ABCDEF
GET /api/v1/nda_status/orpheus%40example.com
```

See the [API docs](https://nda.hackclub.com/api/v1/docs) for more information.

Point your agents at the [OpenAPI spec](https://nda.hackclub.com/openapi.json), and [llms.txt](https://nda.hackclub.com/llms.txt).

## information for families

The public `/info` page explains the purpose of the Hack Club NDA
in accessible language for members, parents, and guardians.

It is general information only and does not replace the agreement.
The wording should remain consistent with the actual signing flow,
agreement, and current privacy practices.

