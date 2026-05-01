const COLORS = [
  { name: 'Red', hex: '#FF4B4B' },
  { name: 'Blue', hex: '#0088FF' },
  { name: 'Purple', hex: '#9D4EDD' },
  { name: 'Green', hex: '#00C46A' },
  { name: 'Orange', hex: '#FFB703' },
  { name: 'Pink', hex: '#FF006E' },
  { name: 'Cyan', hex: '#00F5D4' },
  { name: 'Yellow', hex: '#FFE600'}
];

const TOTAL_ROUNDS = 15;
let score = 0, streak = 0, round = 0, running = false, roundStart = 0, answerLocked = false;
let playerName = '';
let timerTimeout;
let leaderboard = JSON.parse(localStorage.getItem('colorclash_lb') || '[]');

// DOM Elements
const screens = {
  start: document.getElementById('screen-start'),
  game: document.getElementById('screen-game'),
  end: document.getElementById('screen-end')
};

const hud = {
  score: document.getElementById('score-disp'),
  streak: document.getElementById('streak-disp'),
  round: document.getElementById('round-disp')
};

const gameArea = {
  wordDisp: document.getElementById('word-display'),
  feedback: document.getElementById('feedback-toast'),
  choices: document.getElementById('choices'),
  progressBar: document.getElementById('progress-bar')
};

const endArea = {
  finalScore: document.getElementById('final-score'),
  bestScore: document.getElementById('best-score'),
  playerRank: document.getElementById('player-rank'),
  leaderboard: document.getElementById('leaderboard')
};

// Event Listeners
document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-restart').addEventListener('click', () => showScreen('start'));
document.getElementById('name-input').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') startGame();
});

// Initialization
function showScreen(screenName) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[screenName].classList.add('active');
}

function startGame() {
  playerName = document.getElementById('name-input').value.trim() || 'Player';
  score = 0;
  streak = 0;
  round = 0;
  running = true;
  updateHud();
  showScreen('game');
  nextRound();
}

function nextRound() {
  if (round >= TOTAL_ROUNDS) {
    endGame();
    return;
  }
  round++;
  answerLocked = false;
  gameArea.feedback.classList.remove('feedback-show');
  
  // Pick colors
  const wordColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  let inkColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  while (inkColor.name === wordColor.name) {
    inkColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  }

  // Set UI
  gameArea.wordDisp.textContent = wordColor.name;
  gameArea.wordDisp.style.color = inkColor.hex;

  // Generate Choices
  const choices = shuffle([inkColor, ...pickOthers(inkColor, 3)]);
  
  gameArea.choices.innerHTML = choices.map(c => `
    <div class="choice-btn" data-color="${c.name}">
      <div class="color-dot" style="background: ${c.hex}"></div>
      <span class="choice-name">${c.name}</span>
    </div>
  `).join('');

  // Attach listeners to new choices
  document.querySelectorAll('.choice-btn').forEach(btn => {
    btn.addEventListener('click', () => handleAnswer(btn.dataset.color, inkColor.name, btn));
  });

  hud.round.textContent = `${round}/${TOTAL_ROUNDS}`;
  roundStart = Date.now();
  startTimer();
}

function startTimer() {
  clearTimeout(timerTimeout);
  
  // Reset bar immediately
  gameArea.progressBar.style.transition = 'none';
  gameArea.progressBar.style.width = '100%';
  
  // Force reflow
  void gameArea.progressBar.offsetWidth;
  
  const duration = Math.max(1200, 3000 - round * 100);
  
  // Start animation
  gameArea.progressBar.style.transition = `width ${duration}ms linear`;
  gameArea.progressBar.style.width = '0%';
  
  timerTimeout = setTimeout(() => {
    if (!answerLocked && running) {
      handleAnswer(null, 'timeout', null);
    }
  }, duration);
}

function handleAnswer(chosen, correct, btnEl) {
  if (answerLocked || !running) return;
  answerLocked = true;
  clearTimeout(timerTimeout);
  
  // Pause progress bar at current width
  const computedWidth = window.getComputedStyle(gameArea.progressBar).width;
  gameArea.progressBar.style.transition = 'none';
  gameArea.progressBar.style.width = computedWidth;

  const elapsed = Date.now() - roundStart;
  const isCorrect = chosen === correct;

  // Highlight choices
  document.querySelectorAll('.choice-btn').forEach(el => {
    el.style.pointerEvents = 'none';
    if (el.dataset.color === correct) {
      el.classList.add('correct');
    } else if (el.dataset.color === chosen && !isCorrect) {
      el.classList.add('wrong');
    }
  });

  if (isCorrect) {
    const speedBonus = Math.max(0, 3000 - elapsed);
    const pts = Math.round(100 + (speedBonus / 20) * (1 + streak * 0.2));
    score += pts;
    streak++;
    const message = streak > 3 ? `+${pts} 🔥` : `+${pts}`;
    showFeedback(message, 'var(--correct)');
  } else {
    streak = 0;
    showFeedback(chosen ? 'Wrong!' : 'Time Up!', 'var(--wrong)');
    // Vibrate if supported
    if(navigator.vibrate) navigator.vibrate(200);
  }

  updateHud();
  setTimeout(nextRound, 800);
}

function showFeedback(text, color) {
  gameArea.feedback.textContent = text;
  gameArea.feedback.style.color = color;
  gameArea.feedback.classList.remove('feedback-show');
  void gameArea.feedback.offsetWidth; // Force reflow
  gameArea.feedback.classList.add('feedback-show');
}

function updateHud() {
  hud.score.textContent = score;
  hud.streak.textContent = streak;
}

function endGame() {
  running = false;
  clearTimeout(timerTimeout);

  // Load existing leaderboard (to handle potential concurrent tabs)
  leaderboard = JSON.parse(localStorage.getItem('colorclash_lb') || '[]');
  
  // Add current score
  const newEntry = { name: playerName, score, date: Date.now() };
  leaderboard.push(newEntry);
  leaderboard.sort((a, b) => b.score - a.score);
  
  // Remove duplicates based on date (in case of re-saves), then keep top 5
  leaderboard = leaderboard.slice(0, 5);
  localStorage.setItem('colorclash_lb', JSON.stringify(leaderboard));

  const bestScore = leaderboard[0]?.score || score;
  const myRank = leaderboard.findIndex(e => e.name === newEntry.name && e.score === newEntry.score && e.date === newEntry.date) + 1;

  // Populate End Screen
  endArea.finalScore.textContent = score;
  endArea.bestScore.textContent = bestScore;
  endArea.playerRank.textContent = myRank ? `#${myRank}` : '—';

  endArea.leaderboard.innerHTML = leaderboard.map((e, i) => `
    <div class="lb-row ${(e.name === newEntry.name && e.score === newEntry.score && e.date === newEntry.date) ? 'me' : ''}">
      <span class="lb-rank">${i + 1}</span>
      <span class="lb-name">${e.name}</span>
      <span class="lb-score">${e.score}</span>
    </div>
  `).join('');

  showScreen('end');

  // Trigger Confetti if it's a good score
  if (score >= 1000 || myRank === 1) {
    triggerConfetti();
  }
}

function triggerConfetti() {
  if (typeof confetti !== 'undefined') {
    const duration = 3000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: COLORS.map(c => c.hex)
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: COLORS.map(c => c.hex)
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    }());
  }
}

// Utilities
function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function pickOthers(exclude, n) {
  const pool = COLORS.filter(c => c.name !== exclude.name);
  return shuffle(pool).slice(0, n);
}
