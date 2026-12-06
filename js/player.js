/* player.js — AudioPlayer: the single source of truth for playback state.
   It owns the <audio> element and reports changes through events; it never touches the DOM. */
(function (global) {
  'use strict';

  const App = (global.MusicApp = global.MusicApp || {});
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  class AudioPlayer {
    constructor(tracks) {
      this.tracks = new Map(tracks.map((t) => [t.id, t]));
      this.audio = new Audio();
      this.audio.preload = 'metadata';

      this.queue = [];          // array of track ids, in play order
      this.index = -1;          // position within the queue
      this.status = 'idle';     // idle | loading | playing | paused | error
      this.autoplay = true;
      this.failedInRow = 0;     // guards against looping forever when every track fails

      this._handlers = {};
      this._bindAudioEvents();
    }

    // ---- tiny event emitter ----
    on(event, fn) { (this._handlers[event] = this._handlers[event] || []).push(fn); return this; }
    _emit(event, payload) { (this._handlers[event] || []).forEach((fn) => fn(payload)); }

    _setStatus(status) {
      if (this.status === status) return;
      this.status = status;
      this._emit('status', status);
    }

    get current() { return this.tracks.get(this.queue[this.index]) || null; }
    get hasDuration() { return Number.isFinite(this.audio.duration) && this.audio.duration > 0; }
    _snapshot() { return { currentTime: this.audio.currentTime, duration: this.audio.duration }; }

    // ---- public API ----
    setQueue(ids, startId) {
      this.queue = ids.slice();
      const i = this.queue.indexOf(startId);
      this.loadAt(i >= 0 ? i : 0);
    }

    loadAt(index) {
      if (index < 0 || index >= this.queue.length) return;
      this.index = index;
      const track = this.current;
      track.unavailable = false; // allow retrying a track that failed earlier
      this.audio.src = track.src;
      this._setStatus('loading');
      this._emit('trackchange', track);
      this.audio.load();
      this._attemptPlay();
    }

    _attemptPlay() {
      const promise = this.audio.play();
      if (promise && promise.catch) {
        promise.catch((err) => {
          if (err.name === 'AbortError') return; // a newer load superseded this request
          if (err.name === 'NotAllowedError') {
            this._setStatus('paused');
            this._emit('notice', 'The browser blocked playback. Press play to start.');
          }
          // Other failures arrive through the audio "error" event.
        });
      }
    }

    toggle() {
      if (!this.current) return;
      if (this.status === 'error') { this.loadAt(this.index); return; }
      if (this.audio.paused) this._attemptPlay(); else this.audio.pause();
    }

    next({ auto = false } = {}) {
      if (!this.queue.length) return;
      const atEnd = this.index >= this.queue.length - 1;
      if (auto && atEnd) { this._finish('End of playlist.'); return; }
      this.loadAt(atEnd ? 0 : this.index + 1); // manual Next wraps to the first track
    }

    previous() {
      if (!this.current) return;
      // Standard behaviour: restart if more than 3s in, or if already on the first track.
      if (this.audio.currentTime > 3 || this.index === 0) { this.seek(0); return; }
      this.loadAt(this.index - 1);
    }

    seek(seconds) {
      if (seconds !== 0 && !this.hasDuration) return; // metadata not ready yet
      const max = this.hasDuration ? this.audio.duration : 0;
      this.audio.currentTime = clamp(seconds, 0, max);
      this._emit('time', this._snapshot());
    }

    setVolume(value) {
      this.audio.volume = clamp(value, 0, 1);
      if (value > 0 && this.audio.muted) this.audio.muted = false;
    }

    toggleMute() {
      this.audio.muted = !this.audio.muted;
      if (!this.audio.muted && this.audio.volume === 0) this.audio.volume = 0.5;
    }

    _finish(message) {
      this.audio.currentTime = 0;
      this._setStatus('paused');
      this._emit('time', this._snapshot());
      this._emit('notice', message);
    }

    // ---- audio element events ----
    _bindAudioEvents() {
      const a = this.audio;

      a.addEventListener('waiting', () => { if (!a.paused) this._setStatus('loading'); });

      a.addEventListener('playing', () => {
        this.failedInRow = 0;
        this._setStatus('playing');
      });

      a.addEventListener('pause', () => {
        if (!a.ended) this._setStatus('paused'); // "ended" is handled separately
      });

      a.addEventListener('timeupdate', () => this._emit('time', this._snapshot()));

      const onMetadata = () => {
        if (!this.hasDuration || !this.current) return;
        this.current.duration = a.duration;
        if (a.paused && this.status === 'loading') this._setStatus('paused');
        this._emit('metadata', this.current);
      };
      a.addEventListener('loadedmetadata', onMetadata);
      a.addEventListener('durationchange', onMetadata);

      a.addEventListener('ended', () => {
        if (this.autoplay) this.next({ auto: true });
        else this._finish('Playback finished. Autoplay is off.');
      });

      a.addEventListener('error', () => {
        const track = this.current;
        if (!track) return;
        track.unavailable = true;
        this._setStatus('error');
        this._emit('error', track);

        // With autoplay on, skip to the next track, unless everything has failed.
        if (this.autoplay && this.failedInRow < this.queue.length - 1) {
          this.failedInRow++;
          const failedIndex = this.index;
          setTimeout(() => {
            if (this.index === failedIndex && this.status === 'error') this.next({ auto: true });
          }, 800);
        }
      });

      a.addEventListener('volumechange', () =>
        this._emit('volume', { volume: a.volume, muted: a.muted }));
    }
  }

  /** Reads real durations from audio metadata without playing anything. */
  function preloadDurations(tracks, onDuration) {
    tracks.forEach((track) => {
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(probe.duration)) {
          track.duration = probe.duration;
          onDuration(track);
        }
        probe.removeAttribute('src');
        probe.load(); // release the connection
      }, { once: true });
      probe.addEventListener('error', () => {}, { once: true }); // real errors surface on playback
      probe.src = track.src;
    });
  }

  Object.assign(App, { AudioPlayer, preloadDurations });
})(window);