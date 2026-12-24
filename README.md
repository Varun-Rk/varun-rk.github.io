# Varun Marthand — AI Engineer

**Fly through my work, all the way to the Sun.**

This is my portfolio, built as a comic-book space journey. You pilot a small ship from the
cockpit to the Sun. Along the way, every project I've built turns up as a flashback in
deep space, and each one opens a comic page about the work.

I'm an AI engineer in Pune, India. I build AI agents, computer vision and applied ML systems.

## How to fly

- **Scroll** to fly forward. Scroll back to rewind.
- **Pull the lever** in the cockpit to launch. It turns the sound on, then the launch plays itself like a short
  film. Click to skip it, or scroll back to stop it.
- **Fight your way in.** A boss guards each flashback, and its special attack does something to your
  ship: splits it, freezes it, folds it into a paper plane. Click or tap the boss twice to break
  free, or press Space. You can't lose.
- In **Projects**, pick a project to read about it or switch to **Play encounters** and choose a boss. Use the arrow keys to move between cards.
- **Click empty space** between fights to fire the twin lasers.
- **Sound** starts on your first click, tap, Enter or Space. Use the speaker in the top bar
  to mute the flight. Your browser remembers the choice on your next visit.
  The cockpit is calm. Holst's *Jupiter* takes over at launch and *Mars* plays in boss fights,
  both from [public domain recordings](https://commons.wikimedia.org/wiki/File:Holst_The_Planets_Jupiter.ogg) by a United States Air Force band.
- **Jump anywhere** with the dots on the right, or use **Explore work** to go straight to the first flashback.
- **Move the mouse** to steer the ship a little.

## The route

1. **The cockpit** — a short radio call from HQ as the Sun rises over Earth. Eight projects
   light up on the radar. Pick one to jump to it, or scroll on to the countdown.
2. **Pilot's log** — follow a package through three animated panels, flip my pilot ID,
   or use **Pause** and **Replay** to control the comic. Flight hours shows my GitHub activity
   when the calendar is available.
3. **Eight flashbacks** — one past project each (see below).
4. **Ports of call** — scroll to fly the rocket between five roles, or choose
   **Current role** to jump straight to LayerFive.
5. **Armory** — explore 42 tools across four animated 3D racks. Pick a tool with
   a colored tip to see the flashbacks where I used it. **Pause** freezes the
   equipment and **Reload** runs the loading sequence again.
6. **The Sun** — the end of the line, and how to reach me.

Six chapters connect the acts. Fly through the launch gate, join nine scouts, cross
the engine room, pass a camera iris, dodge asteroids and approach the Sun.
The diamonds on the route jump straight to the middle of each scene.

## The flashbacks

The mission is the Sun. The flashbacks are past projects that get in the way, and they come in
three acts. First the agents, which answer, act on their own, then learn whether their advice
worked. Then the data and ML products underneath. Last, the computer vision work where I learned
to make models work on the factory floor.

| # | Project | Encounter | Result |
|---|---|---|---|
| 01 | Conversational AI Agent for Marketing Analytics | Prism storm | ~90 tools across 13 skills, loaded only when a question needs them |
| 02 | Autonomous Ad-Account Agents | The sky ray | 9 agents that never wait to be asked |
| 03 | AI Inbox & Outcome Tracking | Borrowed time | Daily checks on whether each recommendation actually worked |
| 04 | Bayesian Marketing-Mix Modeling | Gravity well | Priors tuned automatically from real platform data, with no hand-fitting |
| 05 | Multilingual Content Categorization | Paper migration | ~10M page visits a day, each routed to a translation model picked for its language |
| 06 | Platform Backend & Tracking SDKs | The night express | Ad-platform ingestion, Django APIs, and mobile SDKs that start tracking in 2 lines |
| 07 | Video Analytics for Automotive Assembly Lines | The watcher | −50% per-frame latency after moving inference to TensorRT |
| 08 | Process Monitoring for Chemical Manufacturing | Blue giant | Exact phase-change timing (liquid to powder), live at <100ms across three streams |

**How it works** plays at your scrolling speed. A ring fills around the current step
and finished steps get a checkmark. With sound on, each moment has its own effect. A soft pad
swells and fades behind it. Choose **Skip** to jump to the end, scroll back to rewind, pick a
numbered step to jump to it, or press **Replay** to start over. Drag the model or use the cube button to
turn it. With reduced motion enabled, nothing is held and the steps show still frames.

The story and result are on the same page. Expand **Under the hood** for the
original animated diagram and technical details. Without WebGL, the diagram
appears in the player itself.
The chapter introductions use a tilted crawl that follows your scroll position.

## Get in touch

I'm always up for talking about agents, applied ML or hard data
problems, whether it's a role, a project or just a question.

- **Email:** [varunrk777@gmail.com](mailto:varunrk777@gmail.com)
- **GitHub:** [Varun-Rk](https://github.com/Varun-Rk)
- **LinkedIn:** [varun-marthand](https://www.linkedin.com/in/varun-marthand/)

## For every visitor

- **Phones:** the whole journey works on a phone.
- **Reduced motion:** if your system asks for less motion, the cards fade in calmly and the
  shaking, flashes and fights are switched off.
- **No JavaScript:** everything reads as a plain comic page.
- **Keyboard:** you can tab through every card and link, and there's a "Skip to contact"
  link at the top.

## About this site

The site uses static HTML, CSS and JavaScript. The 3D spacecraft, orbital gates and
planet shader in `assets/js/orbit.js` use a local Three.js 0.187.0 bundle
(`assets/vendor/three.js`, MIT license alongside). The illustrated Canvas 2D flight
in `assets/js/space.js` also works without WebGL 2. Web Audio mixes the instrumental score,
engine ambience and effects in `assets/audio/` after interaction. Wind follows scroll speed,
and the ambient score plays once, fading into the ship’s background sounds. The flight-hours graph is refreshed from GitHub every day.

To run it yourself, serve this folder with any static server, for example
`python3 -m http.server 8000`, and open <http://localhost:8000/>.
