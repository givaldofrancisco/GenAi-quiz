// GenAI Quiz logic extracted from inline script
(function(){
  const CHANNEL_KEY = 'genai_quiz_state_v1';
  const CHANNEL_TS = 'genai_quiz_state_ts_v1';

  function broadcastState() {
    try {
      const payload = JSON.stringify(gameState);
      localStorage.setItem(CHANNEL_KEY, payload);
      localStorage.setItem(CHANNEL_TS, String(Date.now()));
    } catch (e) { console.warn('Broadcast failed', e); }
  }
  function readBroadcast() {
    try {
      const payload = localStorage.getItem(CHANNEL_KEY);
      if (payload) return JSON.parse(payload);
    } catch (e) { console.warn('Read broadcast failed', e); }
    return null;
  }

  window.gameState = {
    mode: null,
    sessionCode: null,
    playerName: null,
    isHost: false,
    currentQuestion: -1,
    participants: {},
    answers: {},
    revealed: false
  };

  window.saveGameState = function() {
    try { window.gameData = JSON.stringify(gameState); } catch {}
    broadcastState();
  };
  window.loadGameState = function() {
    if (window.gameData) {
      try { window.gameState = JSON.parse(window.gameData); } catch(e) {}
    }
    const shared = readBroadcast();
    if (shared) window.gameState = shared;
  };

  function generateSessionCode() { return Math.random().toString(36).substr(2, 4).toUpperCase(); }

  window.selectMode = function selectMode(mode) {
    gameState.mode = mode;
    document.getElementById('modeSelection').classList.add('hidden');
    if (mode === 'host') {
      gameState.isHost = true;
      gameState.sessionCode = generateSessionCode();
      gameState.participants = {};
      gameState.answers = {};
      gameState.currentQuestion = -1;
      gameState.revealed = false;
      document.getElementById('hostSetup').classList.remove('hidden');
      document.getElementById('sessionCode').textContent = gameState.sessionCode;
      saveGameState();
      pollParticipants();
    } else {
      document.getElementById('playerJoin').classList.remove('hidden');
    }
  }

  function pollParticipants() {
    if (!gameState.isHost) return;
    const update = () => {
      loadGameState();
      const count = Object.keys(gameState.participants || {}).length;
      const pCount = document.getElementById('participantCount');
      if (pCount) pCount.textContent = count;
      const list = document.getElementById('participantsList');
      if (list) {
        list.innerHTML = '';
        Object.entries(gameState.participants).forEach(([id, name]) => {
          const answered = gameState.currentQuestion >= 0 && gameState.answers[gameState.currentQuestion] && gameState.answers[gameState.currentQuestion][id] !== undefined;
          const badge = document.createElement('div');
          badge.className = 'participant-badge' + (answered ? ' answered' : '');
          badge.textContent = name;
          list.appendChild(badge);
        });
      }
      const startBtn = document.getElementById('startQuizBtn');
      if (startBtn) startBtn.disabled = count === 0;
    };
    update();
    const interval = setInterval(() => {
      if (document.getElementById('hostSetup').classList.contains('hidden')) { clearInterval(interval); return; }
      update();
    }, 1000);
  }

  window.joinSession = function joinSession() {
    const name = document.getElementById('playerName').value.trim();
    const code = document.getElementById('joinSessionCode').value.trim().toUpperCase();
    if (!name) { alert('Please enter your name'); return; }
    if (code.length !== 4) { alert('Please enter a valid session code'); return; }
    loadGameState();
    if (!gameState.sessionCode || gameState.sessionCode !== code) { alert('Invalid session code. Please check with the host.'); return; }
    gameState.playerName = name;
    if (!gameState.participants) gameState.participants = {};
    gameState.participants[name] = name;
    saveGameState();
    document.getElementById('playerJoin').classList.add('hidden');
    waitForQuizStart();
  }

  function waitForQuizStart() {
    const el = document.getElementById('quizScreen');
    el.classList.remove('hidden');
    el.innerHTML = '<div style="text-align: center; padding: 60px 20px;"><h2>Welcome, ' + (gameState.playerName || '') + '!</h2><p style="margin-top: 20px; color: #718096; font-size: 1.1em;"><span class="status-indicator status-waiting"></span>Waiting for host to start the quiz...</p></div>';
    const checkInterval = setInterval(function() {
      loadGameState();
      if (gameState.currentQuestion >= 0 && gameState.participants && gameState.participants[gameState.playerName]) {
        clearInterval(checkInterval);
        renderQuestion();
      }
    }, 1000);
  }

  window.startQuizSession = function startQuizSession() {
    gameState.currentQuestion = 0;
    gameState.revealed = false;
    gameState.answers = {};
    saveGameState();
    document.getElementById('hostSetup').classList.add('hidden');
    renderQuestion();
  }

  function selectOption(index) {
    const options = document.querySelectorAll('.option-label');
    options.forEach(o => o.classList.remove('selected'));
    const el = document.getElementById('opt' + index);
    if (el) el.classList.add('selected');
    if (!gameState.answers[gameState.currentQuestion]) gameState.answers[gameState.currentQuestion] = {};
    gameState.answers[gameState.currentQuestion][gameState.playerName] = index;
  }

  function submitAnswer() {
    loadGameState();
    const qIdx = gameState.currentQuestion;
    if (!gameState.answers[qIdx]) gameState.answers[qIdx] = {};
    const answer = gameState.answers[qIdx][gameState.playerName];
    if (answer === undefined) { alert('Please select an option'); return; }
    saveGameState();
    const btn = document.getElementById('submitBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Answer Submitted'; }
  }

  function revealAnswer() { gameState.revealed = true; saveGameState(); renderQuestion(); }
  function nextQuestion() { gameState.currentQuestion += 1; gameState.revealed = false; saveGameState(); renderQuestion(); }

  function showResults() {
    const resultsEl = document.getElementById('resultsScreen');
    let correctByPlayer = {};
    Object.keys(gameState.participants || {}).forEach(p => correctByPlayer[p] = 0);
    window.GENAI_QUESTIONS.forEach((q, qi) => {
      const ansMap = gameState.answers[qi] || {};
      Object.entries(ansMap).forEach(([player, ans]) => {
        if (ans === q.answer) correctByPlayer[player] = (correctByPlayer[player] || 0) + 1;
      });
    });
    let html = '<div class="results-container">';
    html += '<div class="results-title">Quiz Results</div>';
    html += '<table class="stats-table">\n<thead><tr><th>Participant</th><th>Correct</th><th>Wrong</th></tr></thead><tbody>';
    Object.entries(gameState.participants || {}).forEach(([id, name]) => {
      const correct = correctByPlayer[id] || 0;
      const wrong = Math.max(0, window.GENAI_QUESTIONS.length - correct);
      html += '<tr><td>' + name + '</td><td class="correct-count">' + correct + '</td><td class="wrong-count">' + wrong + '</td></tr>';
    });
    html += '</tbody></table>';
    html += '<div class="button-group"><button id="restartBtn">Restart</button></div>';
    html += '</div>';
    resultsEl.innerHTML = html;
    document.getElementById('quizScreen').classList.add('hidden');
    resultsEl.classList.remove('hidden');
    document.getElementById('restartBtn').addEventListener('click', () => {
      localStorage.removeItem(CHANNEL_KEY);
      localStorage.removeItem(CHANNEL_TS);
      window.gameState = { mode: null, sessionCode: null, playerName: null, isHost: false, currentQuestion: -1, participants: {}, answers: {}, revealed: false };
      saveGameState();
      location.reload();
    });
  }

  function renderQuestion() {
    if (gameState.currentQuestion >= window.GENAI_QUESTIONS.length) { showResults(); return; }
    const q = window.GENAI_QUESTIONS[gameState.currentQuestion];
    const isHost = !!gameState.isHost;
    const playerName = gameState.playerName;
    loadGameState();
    const hasAnswered = gameState.answers[gameState.currentQuestion] && playerName && gameState.answers[gameState.currentQuestion][playerName] !== undefined;
    const isRevealed = !!gameState.revealed;
    let html = '<div class="question-block">' +
               '<div class="question-header"><span>Question ' + (gameState.currentQuestion + 1) + ' of ' + window.GENAI_QUESTIONS.length + '</span><span style="color: #667eea;">' + q.category + '</span></div>' +
               '<div class="question-text">' + q.q + '</div>' +
               '<div class="options" id="options">';
    if (isRevealed) {
      const questionAnswers = gameState.answers[gameState.currentQuestion] || {};
      const voteCounts = {};
      q.options.forEach((_, i) => voteCounts[i] = 0);
      Object.values(questionAnswers).forEach(a => { if (a in voteCounts) voteCounts[a]++; });
      q.options.forEach((opt, i) => {
        const isCorrect = i === q.answer;
        const votes = voteCounts[i] || 0;
        const className = isCorrect ? 'correct' : (votes > 0 ? 'wrong' : '');
        html += '<div class="option-label ' + className + '">' + opt + (votes > 0 ? ('<span class="option-votes">' + votes + ' vote' + (votes !== 1 ? 's' : '') + '</span>') : '') + '</div>';
      });
      html += '</div><div class="explanation"><strong>Explanation:</strong><br>' + q.explanation + '</div>';
      if (isHost) {
        html += '<div class="button-group"><button id="nextQuestionBtn">' + (gameState.currentQuestion < window.GENAI_QUESTIONS.length - 1 ? 'Next Question' : 'Finish') + '</button></div>';
      } else {
        html += '<div style="text-align: center; margin-top: 25px; color: #718096;"><span class="status-indicator status-waiting"></span>Waiting for host to continue...</div>';
      }
    } else {
      q.options.forEach((opt, i) => {
        const selected = hasAnswered && gameState.answers[gameState.currentQuestion][playerName] === i;
        html += '<div class="option-label ' + (selected ? 'selected' : '') + '" data-option="' + i + '" id="opt' + i + '">' + opt + '</div>';
      });
      html += '</div>';
      if (!isHost) {
        html += '<div class="button-group"><button id="submitBtn" ' + (hasAnswered ? 'disabled' : '') + '>' + (hasAnswered ? 'Answer Submitted' : 'Submit Answer') + '</button></div>';
      } else {
        const totalParticipants = Object.keys(gameState.participants || {}).length;
        const answeredCount = Object.keys(gameState.answers[gameState.currentQuestion] || {}).length;
        html += '<div style="text-align: center; margin-top: 25px;"><div style="margin-bottom: 15px; color: #4a5568;" id="answerCount">' + answeredCount + ' of ' + totalParticipants + ' participants answered</div><button id="revealBtn" ' + (answeredCount < totalParticipants ? 'disabled' : '') + '>Reveal Answer</button></div>';
      }
    }
    html += '</div>';
    const screen = document.getElementById('quizScreen');
    screen.classList.remove('hidden');
    screen.innerHTML = html;
    if (!isHost && !isRevealed) {
      document.querySelectorAll('.option-label').forEach(label => {
        label.addEventListener('click', function() {
          const index = parseInt(this.getAttribute('data-option'));
          selectOption(index);
        });
      });
      const submitBtn = document.getElementById('submitBtn');
      if (submitBtn) submitBtn.addEventListener('click', submitAnswer);
      const checkInterval = setInterval(function() {
        loadGameState();
        if (gameState.revealed) { clearInterval(checkInterval); renderQuestion(); }
      }, 1000);
    }
    if (isHost && !isRevealed) {
      const revealBtn = document.getElementById('revealBtn');
      if (revealBtn) revealBtn.addEventListener('click', function(){ gameState.revealed = true; saveGameState(); renderQuestion(); });
      const checkInterval = setInterval(function() {
        loadGameState();
        const totalParticipants = Object.keys(gameState.participants || {}).length;
        const answeredCount = Object.keys(gameState.answers[gameState.currentQuestion] || {}).length;
        const countEl = document.getElementById('answerCount');
        if (countEl) countEl.textContent = answeredCount + ' of ' + totalParticipants + ' participants answered';
        if (revealBtn) revealBtn.disabled = answeredCount < totalParticipants || totalParticipants === 0;
        if (gameState.revealed) { clearInterval(checkInterval); renderQuestion(); }
      }, 1000);
    }
    if (isHost && isRevealed) {
      const nextBtn = document.getElementById('nextQuestionBtn');
      if (nextBtn) nextBtn.addEventListener('click', () => {
        if (gameState.currentQuestion >= window.GENAI_QUESTIONS.length - 1) { showResults(); }
        else { nextQuestion(); }
      });
    }
  }

  function cancelSession() {
    localStorage.removeItem(CHANNEL_KEY);
    localStorage.removeItem(CHANNEL_TS);
    window.gameState = { mode: null, sessionCode: null, playerName: null, isHost: false, currentQuestion: -1, participants: {}, answers: {}, revealed: false };
    saveGameState();
    location.reload();
  }

  window.addEventListener('load', () => {
    document.getElementById('hostCard').addEventListener('click', () => selectMode('host'));
    document.getElementById('playerCard').addEventListener('click', () => selectMode('player'));
    document.getElementById('joinBtn').addEventListener('click', joinSession);
    document.getElementById('backBtn').addEventListener('click', () => { location.reload(); });
    document.getElementById('startQuizBtn').addEventListener('click', startQuizSession);
    document.getElementById('cancelBtn').addEventListener('click', cancelSession);
    document.getElementById('joinSessionCode').addEventListener('keyup', (e) => { if (e.key === 'Enter') joinSession(); });
    document.getElementById('playerName').addEventListener('keyup', (e) => { if (e.key === 'Enter') joinSession(); });
  });
})();

