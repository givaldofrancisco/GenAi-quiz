// Simple localStorage-backed store shared by host and participants
(function(){
  const STORAGE_KEY = 'genai_quiz_state_v3';
  const PARTICIPANT_KEY = 'genai_quiz_participant_id';

  function createState() {
    return {
      currentIndex: 0,
      revealed: false,
      finished: false,
      participants: {}, // id -> { name, answers: { [questionIndex]: optionIndex } }
      responses: {}, // questionIndex -> { participantId: optionIndex }
      lastUpdated: Date.now()
    };
  }

  function normalize(state) {
    if (!state || typeof state !== 'object') return null;
    state.currentIndex = Number.isInteger(state.currentIndex) ? state.currentIndex : 0;
    state.revealed = !!state.revealed;
    state.finished = !!state.finished;
    if (state.answers) delete state.answers; // backwards compatibility with older state versions
    if (!state.participants || typeof state.participants !== 'object') {
      state.participants = {};
    }
    if (!state.responses || typeof state.responses !== 'object') {
      state.responses = {};
    }
    Object.keys(state.participants).forEach(id => {
      const participant = state.participants[id];
      if (!participant || typeof participant !== 'object') {
        delete state.participants[id];
        return;
      }
      if (!participant.name) participant.name = 'Participant';
      if (!participant.answers || typeof participant.answers !== 'object') {
        participant.answers = {};
      }
    });
    Object.keys(state.responses).forEach(qIdx => {
      const resp = state.responses[qIdx];
      if (!resp || typeof resp !== 'object') {
        delete state.responses[qIdx];
      }
    });
    if (!state.lastUpdated) state.lastUpdated = Date.now();
    return state;
  }

  function getStateRaw() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalize(JSON.parse(raw));
    } catch (e) {
      console.warn('Erro ao ler estado do quiz:', e);
      return null;
    }
  }

  function setState(state) {
    state.lastUpdated = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  function ensureState() {
    let state = getStateRaw();
    if (!state) {
      state = createState();
      setState(state);
    }
    return state;
  }

  function update(mutator) {
    const state = ensureState();
    mutator(state);
    return setState(state);
  }

  function getParticipantId() {
    return localStorage.getItem(PARTICIPANT_KEY);
  }

  function setParticipantId(id) {
    localStorage.setItem(PARTICIPANT_KEY, id);
  }

  function clearParticipantId() {
    localStorage.removeItem(PARTICIPANT_KEY);
  }

  function generateId() {
    return 'p' + Math.random().toString(36).slice(2, 10);
  }

  window.quizStore = {
    createState,
    getState: () => getStateRaw() || createState(),
    ensureState,
    setState,
    update,
    getParticipantId,
    setParticipantId,
    clearParticipantId,
    generateId
  };
})();
