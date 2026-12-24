<div align="center">

<img src="client/public/icons/icon-192.png" width="96" alt="" />

# Parierr

**Challenges on stage, chips on your phone.**

A betting party game for a group of friends: a few of them take on a challenge, everyone else bets chips on the outcome from their phone.

[![Docker image](https://github.com/nathan71370/parierr/actions/workflows/docker.yml/badge.svg)](https://github.com/nathan71370/parierr/actions/workflows/docker.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-black)](LICENSE)

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

</div>

![The host screen once bets are closed: three players on stage, the odds of each, and the ranking](docs/screenshots/host.png)

## What it does

- **One screen for the room, one phone each**: the host opens a game on a TV, a laptop or a phone; players scan the QR code or type the four-letter code. No account, nothing to install.
- **68 challenges to start with**: physical, skill, brain, and a New Year's Eve pack (the twelve grapes, the toast without "um", counting to midnight in your head…). Draw one at random, pick one from the list, or write your own. The ones you write stay on the host's device and are back in the library of the next game; copy them as a plain list, or paste one in.
- **Three ways to bet**: *versus* (who wins?), *pass or fail* (one player tries, will they make it?) and *teams* (two sides, which one wins?).
- **Hidden odds**: nobody sees what the others bet until bets are closed, then the odds show on every screen.
- **Losers pay winners**: losing stakes are shared between winning bets in proportion to their stake. A winning bet always earns a minimum, and the player who wins on stage gets a reward.
- **Jokers**: each player holds a couple of ×2 jokers for the whole game, to double the gain of a bet they feel sure about.
- **Bets of the night**: the host opens a question for the whole evening ("who falls asleep first?"), with yes or no, one of the players, or their own answers. Everyone stakes when they like between two challenges, and the host settles it later.
- **Broke? A forfeit**: a player with no chips left draws a forfeit (with or without drinks, your call), then gets chips back from the host or by going on stage.
- **Midnight**: on New Year's Eve the countdown is on every screen, the last ten seconds take the whole screen, then fireworks, and the house gives everyone chips.
- **A real party**: latecomers can join at any time, a phone that fell asleep never blocks a round and comes back on its own, and a restart of the server does not lose the game.
- **The podium**: end the game to get the ranking and the trophies (the oracle, the high roller, the star, the jackpot…), share it as a picture to the group chat, read the story of the evening round by round (the challenge, who was on stage, who won, the biggest gain), then start again with the same players.
- **One-device mode**: no network at all, the phone is passed around and everyone bets in turn.
- **In English or French**, light and dark, sounds and vibrations on phones, installable as an app.

| A player's phone | The result of a round |
| --- | --- |
| <img src="docs/screenshots/phone-bet.png" width="300" alt="A phone during bets: three players to choose from, the stake, and the ×2 joker turned on" /> | ![The host screen after a round: the winner, who won and lost how much, and the buttons for the next round](docs/screenshots/result.png) |

| The challenge library | The podium, dark theme |
| --- | --- |
| ![The library of challenges in a side sheet, with a search field and families](docs/screenshots/library.png) | ![The end of a game in the dark theme: the podium and the trophies](docs/screenshots/podium-dark.png) |

## Install

All you need is Docker. The image is prebuilt for `linux/amd64` and `linux/arm64`.

```bash
docker run -d --name parierr -p 3000:3000 -v parierr-data:/data ghcr.io/nathan71370/parierr:latest
```

Then open http://localhost:3000 on the screen of the party, and let the phones join through the address shown there. With Docker Compose, grab [`compose.yaml`](compose.yaml) and run:

```bash
docker compose up -d
```

Behind Traefik, [`compose.traefik.yaml`](compose.traefik.yaml) does the same without publishing a port. To build the image from source instead of pulling it, add [`compose.build.yaml`](compose.build.yaml).

> [!NOTE]
> Phones must be able to reach the address of the host screen. At home, the local network is enough (`http://192.168.x.x:3000`). For a party elsewhere, serve it under a public host name over https. There is no account: whoever opens a game is its host, and whoever has the code can join it.

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | port the server listens on | `3000` |
| `DATA_DIR` | where games in progress are saved (one JSON file); unset, they live in memory only | `/data` |

A game nobody has touched for 48 hours is forgotten.

## How a round goes

1. The host starts a round: a challenge and the players who go on stage, drawn at random (those who have been on stage the least come first) or chosen by hand.
2. Everyone else bets on their phone, or passes. Bets close when everyone is done, when the timer runs out, or when the host says so.
3. The odds show. The challenge is played for real, in the room.
4. The host taps the winner. Chips move, the ranking updates, and the next round is one tap away.

Chips, stakes, reward, jokers, timer and forfeits are all in the host's settings.

## Development

Node 26. One container in production: a small Node server with [Socket.IO](https://socket.io), which also serves the [Svelte](https://svelte.dev) + Vite web app. The interface is built on [Inkrr](https://github.com/nathan71370/inkrr).

```bash
npm install
npm run dev     # web app on http://localhost:5173, game server on port 3001
npm test        # the game rules
npm run check   # types, server and client
```

The rules live in `shared/`: the same state machine runs on the server for online games and in the browser for the one-device mode. Challenges and forfeits are in `shared/challenges.ts`, texts in `client/src/lib/i18n.svelte.ts`. Add `?midnight=20` to a page's address to see the midnight party 20 seconds later. Contributions are welcome, new challenges included.

## Support

Parierr is free and stays that way. If it is useful to you, you can buy me a coffee.

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="48"></a>

## License

[MIT](LICENSE), nathan71370 and Parierr contributors.
