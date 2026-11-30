// Facts come from each repo's README/docs and from the screenshots themselves.
const S = (f, w, h, c) => ({ f: `assets/img/${f}${f.includes('.') ? '' : '.webp'}`, w, h, c });
const GH = 'https://github.com/Xrnozy/';

window.PROJECTS = [
  {
    id: 'gabai-iot', model: true, no: '01', title: 'GABAI IoT', repo: 'gabai-iot',
    tag: 'Stereo depth that speaks',
    meta: { Year: '2026', Role: 'Solo build', Status: 'Tethered proof of concept', Stack: 'Python · C++ · Raspberry Pi · OpenCV · LiteAnyStereo 2 · 3D-printed enclosure' },
    lede: 'A Raspberry Pi with two webcams, an IMU and a compass streams to a PC. The PC measures depth from the stereo pair, checks the left, ahead and right zones, and speaks short warnings for a blind walker.',
    facts: [
      'Stereo pair 5.07 cm apart, rectified, then neural stereo depth. Unknown pixels are never treated as free space.',
      'Also maps: stereo visual-inertial tracking builds a persistent semi-dense point cloud, viewed live in Rerun.',
      'Says so when it cannot see: "can\'t see ahead", "drop ahead", "tracking delayed". 23 pre-rendered spoken clips.',
      'Honest by design: tethered to a PC, not wearable yet, not safe to rely on.'
    ],
    shots: [
      S('gabai-rr', 1600, 900, 'Rerun replaying a recorded walk (no Pi): stereo pair, depth, confidence, odometry, semi-dense map and the spoken "STOP" guidance'),
      S('gabai-model.jpg', 1600, 1000, 'The GabAi IoT enclosure in 3D: two camera pods, a neck and a body with the speaker grid'),
      S('gabai-cloud.jpg', 1600, 1000, '3D reconstruction: stereo depth turned into a 905,698-point colour model of a stairwell, viewed from a new angle'),
      S('gabai-rerun', 1600, 900, 'Rerun: the fused point cloud and camera path from a recorded walk'),
      S('gabai-calib', 1200, 500, 'Stereo calibration quality: row alignment and board depth error, old versus new calibration'),
      S('gabai-speech', 1100, 520, 'Capture-to-speech time per test run against the 400 ms target'),
      S('gabai-latency', 900, 740, 'Where the 126 ms median goes: capture and network, depth model, alert logic'),
      S('gabai-stability', 1120, 840, 'Ten-minute stability run: frame rate, network delay and temperature')
    ]
  },
  {
    id: 'oficina', no: '02', title: 'OFICINA', repo: 'Oficina',
    tag: 'An office of AI workers on your own machine',
    meta: { Year: '2026', Role: 'Solo build', Status: 'Working desktop app', Stack: 'TypeScript · local-first · tray app' },
    lede: 'A local-first AI agent router. A deterministic workflow engine runs the build loop; AI agents (PM, developer, reviewer, analyst, writer, QA) work inside it. Nothing is kept until you say yes.',
    facts: [
      'You describe the job, the PM plans it, the developer changes your files, your own tests run, a reviewer checks it.',
      'Every step is on a timeline you can replay, with per-agent cost, approvals and checkpoints you can undo.',
      'Custom workflows, provider registry, routing rules and model-tier overrides, all editable in the UI.',
      'Lives in the system tray for quick requests, with light and dark themes.'
    ],
    shots: [
      S('ofi-dashboard', 1440, 900, 'Dashboard: current request, progress, spend, queue and project checks'),
      S('ofi-activity', 1440, 900, 'Live activity: every agent, every step, as it happens'),
      S('ofi-workflow', 1440, 900, 'Workflow editor: the build loop as a graph'),
      S('ofi-timeline', 1440, 900, 'Timeline and replay of a whole run'),
      S('ofi-dark', 1440, 900, 'Dark mode'),
      S('ofi-tasks', 1440, 900, 'Task detail with the real code diff'),
      S('ofi-run', 1600, 664, 'New run: describe the job, pick workflow and budget'),
      S('ofi-tray', 472, 424, 'Tray quick-request')
    ]
  },
  {
    id: 'alalay', no: '03', title: 'ALALAY', repo: 'Alalay',
    tag: 'Offline voice agent for Android',
    meta: { Year: '2026', Role: 'Solo build', Status: 'Spec-driven build', Stack: 'Kotlin · llama.cpp · whisper.cpp (JNI) · Room · Accessibility Service' },
    lede: 'An offline-first, voice-controlled accessibility agent for blind and low-vision Android users in the Philippines. The model runs on the phone. English and Tagalog templates.',
    facts: [
      'Pure-Kotlin agent core: router, safety gate, confirmation gate and a versioned action protocol.',
      'llama.cpp and whisper.cpp vendored and bridged through JNI, arm64 only.',
      'Reads the screen through an Android accessibility service and acts through code-only executors. Sending always needs confirmation.',
      'The screens here are its perception dashboard replaying depth scenes: obstacle grid, relief view, stop and slight-right guidance.'
    ],
    shots: [
      S('alalay-relief', 1600, 741, 'Relief view of the depth scene with a "stop" instruction'),
      S('alalay-recon', 1600, 741, 'Reconstruction with a blocked-path decision'),
      S('alalay-grid', 1600, 741, 'Top-down obstacle grid and guidance panel'),
      S('alalay-stop', 1600, 741, 'Stop state with the camera frustum')
    ]
  },
  {
    id: 'reframe', no: '04', title: 'REFRAME', repo: 'Reframe',
    tag: 'Edit the running site. Write the real source.',
    meta: { Year: '2026', Role: 'OpenAI Build Week', Status: 'Open source', Stack: 'TypeScript · npm workspaces · Playwright · Vitest' },
    lede: 'Visual development for local web projects. Run npx reframe in a project, and the rendered page becomes the editing surface while your repository stays the source of truth.',
    facts: [
      'Detects your framework, attaches to your dev server and injects an editing UI.',
      'Select, resize and restyle elements; describe structural changes in plain language; preview alternatives before accepting.',
      'Every edit maps back to real source files with history you can undo.',
      'Built for the OpenAI Build Week hackathon, with CI and end-to-end tests.'
    ],
    shots: [
      S('reframe-hero.jpg', 1440, 900, 'Product site: "Visual editing for real codebases"'),
      S('reframe-demo', 1440, 900, 'Interactive demo walkthrough'),
      S('reframe-flow.jpg', 1440, 900, 'Why: generators don\'t write to your repo, Reframe does'),
      S('reframe-app', 1440, 900, 'The in-page editing toolbar on a live demo app')
    ]
  },
  {
    id: 'elunsad', no: '05', title: 'eLUNSAD', repo: 'eLungsad',
    tag: 'From student research to government pilots',
    meta: { Year: '2026', Role: 'eGov Hackathon 2026', Status: 'Demo-ready simulation', Stack: 'HTML · CSS · JavaScript · Supabase' },
    lede: 'A web simulation of a government research-to-impact platform. Students submit research, institutions verify it, DOST evaluates it, government runs pilots, and private companies enter facilitated commercialization talks.',
    facts: [
      'Six portals on one origin: student mobile, school, DOST, government, private company and citizen reports.',
      'Each portal keeps its own login session, so one browser can play several roles side by side.',
      'Evaluation pipeline: screening, technical review, similarity check, problem matching, shortlist.',
      'Clearly labelled as a simulation, not an official government system.'
    ],
    shots: [
      S('elunsad-launcher.jpg', 1440, 900, 'Portal launcher: six portals'),
      S('elunsad-dost', 1440, 900, 'DOST portal: evaluation pipeline'),
      S('elunsad-gov', 1440, 900, 'Government portal: matched research and local needs'),
      S('elunsad-citizen', 1440, 900, 'Citizen report portal'),
      S('elunsad-mobile', 1440, 900, 'Student mobile app')
    ]
  },
  {
    id: 'civx', no: '06', title: 'CiVX', repo: 'CiVX-Civic-Visual-XRay',
    tag: 'An X-ray for the city',
    meta: { Year: '2026', Role: 'PUP SparkFest 2026', Status: 'Hackathon build', Stack: 'TypeScript · React · Vite · Firebase · AI worker' },
    lede: 'An AI-powered civic platform for finding, reporting and fixing visible city problems like garbage, potholes and flooding, by connecting citizens, volunteers and local government.',
    facts: [
      'Community website with a public map, cleanup events, volunteer registration and transparency pages.',
      'LGU dashboard for the report queue, verification, assignment, analytics and attendance.',
      'Passive video collection, AI-assisted detection and geospatial duplicate merging.'
    ],
    shots: [
      S('civx-home.jpg', 1440, 900, 'Community site: "See what your city needs"'),
      S('civx-how.jpg', 1440, 900, 'How CiVX works: report with GPS, merge duplicates, respond together')
    ]
  },
  {
    id: 'fourier', no: '07', title: 'FOURIER EDITOR', repo: 'points-to-fourier-editor',
    tag: 'Draw points, get epicycles',
    meta: { Year: '2026', Role: 'Solo build', Status: 'Working tool', Stack: 'JavaScript · Canvas' },
    lede: 'A point editor that turns shapes and letters into Fourier series and animates them as rotating epicycles. Edit the points, preview the animation, export the result.',
    facts: [
      'Point editor beside a live epicycle preview.',
      'Layer, merge and split shapes; letter guides for writing text.',
      'Output, import, timeline and analyzer panels.'
    ],
    shots: [
      S('fourier.jpg', 1440, 900, 'Editor: point canvas, animation preview and Fourier output')
    ]
  },
  {
    id: 'fixit', no: '08', title: 'FIX IT WITH SCRUM', repo: null,
    tag: 'A game where you fake it and run the team',
    meta: { Year: '2026', Role: 'Team project, Algorithms and Complexity PBL', Status: 'Playable, runs locally', Stack: 'Python · FastAPI · SQLite · local language model · HTML and JavaScript' },
    lede: 'A browser game. You are a Scrum Master with a faked résumé, running a bankrupt company\'s team (one AI Product Owner, two AI Developers) across seven sprints. Keep your rating above 2.0 and cover below 100 by choosing which demands to work, delegate, coach or defer.',
    facts: [
      'Most of the pressure comes from fixing short ScrumScript tickets while the team chats in a fake Slack.',
      'The AI teammates run on one PC with no paid API. Students connect to it over Tailscale.',
      'Built spec first and test first: every requirement has an ID, and a named test must pass before it counts as done.',
      'A REST API with an OpenAPI contract, JSON-schema contracts and a rules engine behind the scenes.'
    ],
    shots: [
      S('fixit-1.jpg', 1440, 900, 'Landing page: "You faked your résumé. Now run the team." with the game\'s team chat'),
      S('fixit-2.jpg', 565, 585, 'The game screen: a Scrum coach, a fake team chat with three teammates, and the run and push controls')
    ]
  },
  {
    id: 'macro', no: '09', title: 'MACRO STUDIO', repo: null,
    tag: 'Record, edit and replay mouse and keyboard input',
    meta: { Year: '2026', Role: 'Solo build', Status: 'Working Windows app', Stack: 'C# · WPF · .NET 10 · OpenCvSharp' },
    lede: 'A Windows tool that records mouse and keyboard input, lets you inspect and edit it on a path, a timeline and a table, then replays it. It can also find a button on screen again, with no training, and click it.',
    facts: [
      'Path, timeline, table and inspector views share one selection and playhead.',
      'Undo and redo, copy and paste at the playhead, retime by dragging, and insert key, click, move or scroll steps.',
      'Visual targets: register a button once, and replay finds it again wherever it is.',
      'Recordings are readable .macro.json files, and global hotkeys work while any app has focus.'
    ],
    shots: [
      S('macro-1.jpg', 1600, 860, 'The editor with a sample recording: cursor path, timeline lanes, event table and inspector'),
      S('macro-2.jpg', 600, 146, 'The compact window: record, pause, play and stop')
    ]
  },
  {
    id: 'lumenguide', no: '10', title: 'LUMENGUIDE', repo: 'LumenGuide',
    tag: 'The first version of GabAi: a phone and a PC server',
    meta: { Year: '2026', Role: 'Built with a teammate', Status: 'First version, superseded by GabAi IoT', Stack: 'Python · PyTorch · YOLOv8 · Depth Anything v2 · WebRTC · Kotlin' },
    lede: 'An obstacle detection and navigation system for blind and low-vision walkers. A Python server runs object detection, pothole and road segmentation and depth estimation, then streams detections and guidance to an Android app over WebRTC.',
    facts: [
      'Three threat levels (far, near, close) inside a perspective-shaped collision zone.',
      'Pothole and road segmentation from fine-tuned models.',
      'Three WebRTC data channels carry detections, depth and navigation commands to the phone.',
      'It became the starting point for GabAi and later GabAi IoT.'
    ],
    shots: [
      S('lumen-1.jpg', 1400, 875, 'Pothole and road segmentation predictions from the training run'),
      S('lumen-2.jpg', 1000, 625, 'More validation predictions with confidence scores')
    ]
  }
];

window.ARCHIVE = [
  ['GabAi', 'Python', '2026', 'Street navigation for blind and low-vision users using computer vision and depth estimation. DevKada Online Hackathon 2026.', 'GabAi'],
  ['MindFull', 'Python', '2026', 'Web AI-usage tracker estimating water, electricity and carbon footprint. NextGen Start-up Challenge 2026, Top 10 finalist.', 'MindFull'],
  ['AMD Track 1 Router', 'Python', '2026', 'Routes easy tasks to free local models and only the hardest to paid cloud AI, to cut API cost.', 'Amd-Hackathon-Track-1-Optimizing-Token'],
  ['TokenTrim', 'TypeScript', '2026', 'VS Code extension that compresses project context for GitHub Copilot with adaptive read modes.', 'TokenTrim', 'assets/img/tokentrim.webp'],
  ['Aid-First', 'Java', '2026', 'Android app for school clinic emergencies, appointments and medicine inventory. Grade 12 research project.', 'Aid-first'],
  ['Band-Agent', 'Python', '2026', 'Python agent project.', 'Band-Agent'],
  ['MultiAiAgents', 'JavaScript', '2026', 'Experimental multi-agent dev platform over local Ollama models. Marked buggy and incomplete.', 'MultiAiAgents'],
  ['AI Panelist', 'Python', '2026', 'Research-paper review panel with LLMs. Marked incomplete and dropped.', 'ai-panelist'],
  ['Discord Images to PDF', 'Python', '2026', 'Pulls bot-posted Discord screenshots and builds one-page-per-image PDFs by date.', 'Discord-images-to-pdf'],
  ['UVC Camera', 'Kotlin', '2026', 'Android UVC camera work.', 'uvc-camera'],
  ['Share-Tab-Transcription', 'JavaScript', '2026', 'Tab audio transcription.', 'Share-Tab-Transcription'],
  ['GMeet Share-screen Monitor', 'JavaScript', '2025', 'Browser extension for analyzing screen shares in Google Meet.', 'gmeet-sharescreen-monitoring-extension'],
  ['Bahay-Musika', 'PHP', '2025', 'Portfolio site for a choir group: members, events, performances. 1st-year CS course project.', 'Bahay-Musika'],
  ['IMS', 'Java', '2025', 'Inventory management system with database integration. 1st-year CS.', 'IMS'],
  ['OS Final Project', 'C#', '2025', 'Operating-systems final project.', 'Operating-System-Final-Project'],
  ['Server-Hop Extension', 'JavaScript', '2026', 'Browser extension.', 'server-hop-extension']
].map(([name, lang, year, desc, repo, img]) => ({ name, lang, year, desc, url: GH + repo, img }));

window.GH = GH;

window.HACKATHONS = [
  ['AppsBuilder', '', ''],
  ['InfoTech, Mobile App Development: IOT category', 'Champion', ''],
  ['EGovPH Hackathon 2026', '', 'eLunsad', 'eLungsad'],
  ['DevPost OpenAI Build Week', '', 'Reframe', 'Reframe'],
  ['AMD Developer Hackathon: ACT II', '', 'Token-routing AI router', 'Amd-Hackathon-Track-1-Optimizing-Token'],
  ['PUP Sparkfest 2026', '', 'CiVX', 'CiVX-Civic-Visual-XRay'],
  ['NextGen Start-up Challenge 2026', 'Top 10', 'MindFull', 'MindFull'],
  ['SIKAPTala 2026: Virtual Hackathon', '', ''],
  ['DevKada CODEKADA 2026: The Online Hackathon', '', 'GabAi', 'GabAi'],
  ['INTERCICSKWELA 2026 Hackathon Challenge (Batangas State University)', '', ''],
  ['Asean Youth Challenge 2026', 'National Finalist', ''],
  ['DevKada: CODEKADA Hackathon', '2nd Place', ''],
  ['7th CCIS Hackathon (University of Makati)', '', ''],
  ['InfoTech, Mobile App Development', '', ''],
  ['Hackathon, Game Development (STI Global City)', '', ''],
  ['Tagisan ng Talino Codefest, Android Studio (STI Global City)', '', '']
].map(([name, award, project, repo]) => ({ name, award, project, url: repo ? window.GH + repo : '' }));
