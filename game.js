'use strict';

(() => {
    const $ = id => document.getElementById(id);
    const ui = {
        overlay: $('overlay'), title: $('overlay-title'), kicker: $('overlay-kicker'), copy: $('overlay-copy'),
        action: $('action'), number: $('stage-number'), name: $('stage-name'), count: $('star-count'),
        meter: $('star-meter'), timer: $('timer'), retries: $('retries'), objective: $('objective'),
        best: $('best'), sound: $('sound'), skins: [...document.querySelectorAll('.skin')]
    };
    const width = 960;
    const height = 540;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!window.Phaser) {
        ui.copy.textContent = 'Phaser could not load. Check your internet connection and reload the page.';
        ui.action.textContent = 'Reload';
        ui.action.disabled = false;
        ui.action.onclick = () => location.reload();
        return;
    }
    const hues = { violet: 0, mint: 230, sunset: 100 };
    const jumpKeys = ['KeyW', 'ArrowUp', 'Space'];
    const dropKeys = ['KeyS', 'ArrowDown'];
    const movementKeys = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', ...jumpKeys, ...dropKeys]);

    function readPreference(name) {
        try { return localStorage.getItem(`night-circuit:${name}`); }
        catch { return null; }
    }

    function savePreference(name, value) {
        try { localStorage.setItem(`night-circuit:${name}`, value); }
        catch { /* The game is playable even when storage is disabled. */ }
    }

    let skin = readPreference('skin');
    if (!Object.hasOwn(hues, skin)) skin = 'violet';
    let soundOn = readPreference('sound') === 'on';
    let best = Number(readPreference('best'));
    if (!Number.isFinite(best) || best < 0) best = 0;
    let audio;
    let stage = 0;
    let elapsed = 0;
    let retries = 0;
    let state = 'intro';
    let activeScene;
    let action;

    function formatTime(ms) {
        const tenths = Math.floor(ms / 100);
        const minutes = String(Math.floor(tenths / 600)).padStart(2, '0');
        const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
        return `${minutes}:${seconds}.${tenths % 10}`;
    }

    function unlockAudio() {
        if (!soundOn || !window.AudioContext) return;
        audio ??= new AudioContext();
        if (audio.state === 'suspended') audio.resume().catch(() => {});
    }

    function tone(notes) {
        if (!soundOn || audio?.state !== 'running') return;
        notes.forEach((frequency, index) => {
            const start = audio.currentTime + index * .085;
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            oscillator.type = 'triangle';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(.07, start);
            gain.gain.exponentialRampToValueAtTime(.001, start + .14);
            oscillator.connect(gain).connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + .14);
        });
    }

    function updatePreferences() {
        for (const button of ui.skins) button.setAttribute('aria-pressed', button.dataset.skin === skin);
        ui.sound.setAttribute('aria-pressed', soundOn);
        ui.sound.textContent = soundOn ? 'Sound on' : 'Sound off';
        ui.best.textContent = best ? formatTime(best) : '—';
    }

    function returnToPlayfield(event) {
        if (state === 'playing' && event.detail > 0) activeScene.game.canvas.focus({ preventScroll: true });
    }

    for (const button of ui.skins) button.addEventListener('click', event => {
        skin = button.dataset.skin;
        savePreference('skin', skin);
        updatePreferences();
        activeScene?.dressPilot();
        returnToPlayfield(event);
    });
    ui.sound.addEventListener('click', event => {
        soundOn = !soundOn;
        savePreference('sound', soundOn ? 'on' : 'off');
        updatePreferences();
        unlockAudio();
        tone([660]);
        returnToPlayfield(event);
    });
    ui.action.addEventListener('click', () => {
        unlockAudio();
        action?.();
    });
    document.addEventListener('keydown', event => {
        if (event.code !== 'Escape' || event.repeat) return;
        if (state === 'playing') activeScene.pauseRun();
        else if (state === 'paused') startPlaying(activeScene);
    });
    updatePreferences();

    function showOverlay(kicker, title, copy, button, onClick, focus = true) {
        ui.kicker.textContent = kicker;
        ui.title.textContent = title;
        ui.copy.textContent = copy;
        ui.action.textContent = button;
        ui.action.disabled = false;
        action = onClick;
        ui.overlay.hidden = false;
        if (focus) ui.action.focus({ preventScroll: true });
    }

    function startPlaying(scene) {
        state = 'playing';
        action = null;
        ui.overlay.hidden = true;
        scene.game.canvas.focus({ preventScroll: true });
        scene.physics.resume();
        scene.pilot.anims.resume();
    }

    function restartAt(scene, index) {
        stage = index;
        state = 'loading';
        action = null;
        ui.action.disabled = true;
        scene.scene.restart();
    }

    function updateHud(level, collected, objective) {
        ui.number.textContent = `SECTOR ${String(stage + 1).padStart(2, '0')} / ${String(LEVELS.length).padStart(2, '0')}`;
        ui.name.textContent = level.name;
        ui.count.textContent = `STARS ${collected} / ${level.stars.length}`;
        if (ui.meter.childElementCount !== level.stars.length) {
            ui.meter.replaceChildren(...level.stars.map(() => document.createElement('i')));
        }
        [...ui.meter.children].forEach((marker, index) => marker.classList.toggle('lit', index < collected));
        ui.retries.textContent = `RETRIES ${retries}`;
        if (ui.objective.textContent !== objective) ui.objective.textContent = objective;
    }

    // A deterministic sky keeps each sector visually consistent between attempts.
    function rng(seed) {
        return () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    function paintSky(textures, key, palette, index) {
        if (textures.exists(key)) return;
        const texture = textures.createCanvas(key, width, height);
        const ctx = texture.getContext();
        const [night, haze, glow] = palette;
        const random = rng(42 + index * 100);
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#0c1026');
        sky.addColorStop(.58, night);
        sky.addColorStop(1, haze);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        const moonX = [710, 245, 753][index];
        const moonY = [149, 175, 131][index];
        const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 185);
        halo.addColorStop(0, `${glow}70`);
        halo.addColorStop(1, `${glow}00`);
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);

        ctx.fillStyle = '#dbe7ff';
        for (let i = 0; i < 145; i++) {
            ctx.globalAlpha = .15 + random() * .52;
            const size = i % 19 === 0 ? 2 : 1;
            ctx.fillRect(Math.floor(random() * width), Math.floor(random() * 350), size, size);
        }
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.beginPath();
        ctx.arc(moonX, moonY, 47, 0, Math.PI * 2);
        ctx.clip();
        const moon = ctx.createLinearGradient(0, moonY - 47, 0, moonY + 47);
        moon.addColorStop(0, `${glow}cc`);
        moon.addColorStop(1, `${glow}30`);
        ctx.fillStyle = moon;
        ctx.fillRect(moonX - 47, moonY - 47, 94, 94);
        ctx.fillStyle = `${night}65`;
        for (let y = moonY + 2, h = 2; y < moonY + 47; y += 6 + h++) ctx.fillRect(moonX - 47, y, 94, h);
        ctx.restore();

        ['#15182d', '#101529', '#0b1021'].forEach((color, layer) => {
            const base = 325 + layer * 50;
            const step = 84 + layer * 19;
            ctx.beginPath();
            ctx.moveTo(0, base + 15);
            for (let x = 0; x <= width + step; x += step) {
                ctx.lineTo(x + step * .49, base - 25 - random() * 62);
                ctx.lineTo(x + step, base + random() * 33);
            }
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
        });

        ctx.strokeStyle = `${glow}17`;
        ctx.beginPath();
        for (let x = -width; x <= width * 2; x += 85) {
            ctx.moveTo(width / 2 + (x - width / 2) * .1, 415);
            ctx.lineTo(x, height);
        }
        for (const y of [424, 436, 453, 478, 512]) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
        texture.refresh();
    }

    class Circuit extends Phaser.Scene {
        preload() {
            this.load.on('loaderror', () => { this.assetError = true; });
            this.load.spritesheet('pilot-violet', 'assets/dude.png', { frameWidth: 32, frameHeight: 48 });
            this.load.image('star', 'assets/star.png');
            this.load.image('sentry', 'assets/bomb.png');
        }

        create() {
            if (this.assetError) {
                showOverlay('ASSETS UNAVAILABLE', 'Could not load the game', 'Reload the page to try again.', 'Reload', () => location.reload());
                return;
            }
            activeScene = this;
            this.level = LEVELS[stage];
            this.accent = Phaser.Display.Color.HexStringToColor(this.level.palette[2]).color;
            this.gold = Phaser.Display.Color.HexStringToColor(this.level.palette[3]).color;
            this.runClock = 0;
            this.collected = 0;
            this.gateOpen = false;
            this.gateHint = false;
            this.coyote = 0;
            this.jumpBuffer = 0;
            this.heldKeys = new Set();
            this.jumpQueued = false;
            this.dropQueued = false;
            this.liveStars = [];

            const sky = `sky-${stage}`;
            paintSky(this.textures, sky, this.level.palette, stage);
            this.add.image(0, 0, sky).setOrigin(0);
            this.decor = this.add.graphics().setDepth(2);
            this.bursts = this.add.graphics().setDepth(9);
            this.particles = [];
            const random = rng(90 + stage);
            this.motes = Array.from({ length: 32 }, () => [random() * width, random() * height, random() * 6]);

            this.platforms = this.physics.add.staticGroup();
            const platformArt = this.add.graphics().setDepth(3);
            for (const [x, y, w] of this.level.platforms) {
                const slab = this.add.rectangle(x, y + 10, w, 20).setVisible(false);
                this.platforms.add(slab);
                this.drawPlatform(platformArt, x - w / 2, y, w);
            }

            this.prepareSkins();
            const [sx, sy] = this.level.spawn;
            this.pilot = this.physics.add.sprite(sx, sy - 24, `pilot-${skin}`, 4).setDepth(6);
            this.pilot.body.setSize(22, 35).setOffset(5, 12);
            this.physics.add.collider(this.pilot, this.platforms);

            this.level.stars.forEach(([x, y], i) => {
                const sensor = this.add.zone(x, y, 25, 30);
                this.physics.add.existing(sensor, true);
                const icon = this.add.image(x, y, 'star').setDepth(5);
                this.liveStars.push({ x, y, i, icon, collected: false });
                this.physics.add.overlap(this.pilot, sensor, () => this.collect(sensor, this.liveStars[i]));
            });

            this.patrols = this.level.sentries.map(([lo, hi, y, period]) => {
                const icon = this.add.image(lo, y, 'sentry').setScale(1.45).setDepth(5);
                const sensor = this.add.zone(lo, y, 23, 21);
                this.physics.add.existing(sensor, true);
                this.physics.add.overlap(this.pilot, sensor, () => this.crash('You hit a sentry.'));
                return { lo, hi, y, period, icon, sensor };
            });

            const [gx, gy] = this.level.gate;
            this.gate = this.add.zone(gx, gy - 36, 36, 68);
            this.physics.add.existing(this.gate, true);
            this.physics.add.overlap(this.pilot, this.gate, () => this.enterGate());

            const canvas = this.game.canvas;
            canvas.tabIndex = 0;
            canvas.setAttribute('aria-label', 'Star Collector playfield');
            // Mouse users can restore keyboard focus without clicking another control.
            canvas.onpointerdown = () => canvas.focus({ preventScroll: true });
            canvas.onkeydown = event => {
                if (!movementKeys.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
                event.preventDefault();
                if (state !== 'playing') return;
                if (!event.repeat) {
                    if (jumpKeys.includes(event.code)) this.jumpQueued = true;
                    if (dropKeys.includes(event.code)) this.dropQueued = true;
                }
                this.heldKeys.add(event.code);
            };
            canvas.onkeyup = event => this.heldKeys.delete(event.code);
            canvas.onblur = () => {
                this.heldKeys.clear();
                this.jumpQueued = this.dropQueued = false;
            };

            updateHud(this.level, 0, this.level.route);
            ui.timer.textContent = formatTime(elapsed);
            if (state === 'intro') {
                this.physics.pause();
                showOverlay('THREE SECTORS · ONE CIRCUIT', 'Night Circuit',
                    'Collect every star to power the gate. Cross three sectors, dodge sentries, and set a personal best.',
                    'Start run', () => startPlaying(this), false);
            } else {
                startPlaying(this);
            }
        }

        prepareSkins() {
            const source = this.textures.get('pilot-violet').getSourceImage();
            for (const [name, hue] of Object.entries(hues)) {
                const key = `pilot-${name}`;
                if (hue && !this.textures.exists(key)) {
                    const texture = this.textures.createCanvas(key, source.width, source.height);
                    const ctx = texture.getContext();
                    ctx.filter = `hue-rotate(${hue}deg)`;
                    ctx.drawImage(source, 0, 0);
                    ctx.filter = 'none';
                    for (let frame = 0; frame < 9; frame++) texture.add(frame, 0, frame * 32, 0, 32, 48);
                    texture.refresh();
                }
                const animation = `walk-${name}`;
                if (!this.anims.exists(animation)) {
                    this.anims.create({ key: animation,
                        frames: this.anims.generateFrameNumbers(key, { start: 5, end: 8 }),
                        frameRate: 12, repeat: -1 });
                }
            }
        }

        dressPilot() {
            if (!this.pilot) return;
            this.pilot.anims.stop();
            this.pilot.setTexture(`pilot-${skin}`, 4);
        }

        drawPlatform(g, x, y, w) {
            g.fillStyle(this.accent, .10).fillRoundedRect(x - 3, y - 4, w + 6, 32, 5);
            g.fillStyle(0x161b30).fillRoundedRect(x, y, w, 24, 4);
            g.fillStyle(0x252948).fillRect(x + 2, y + 3, w - 4, 8);
            g.fillStyle(this.accent, .88).fillRect(x + 3, y, w - 6, 2);
            g.fillStyle(this.accent, .28);
            for (let s = x + 12; s < x + w - 12; s += 20) g.fillRect(s, y + 14, 7, 2);
            g.fillStyle(this.gold, .7).fillRect(x + 4, y + 4, 4, 4).fillRect(x + w - 8, y + 4, 4, 4);
        }

        update(time, delta) {
            this.paintEffects(time, delta);
            if (!this.pilot) return;
            if (state !== 'playing') return;

            elapsed += delta;
            this.runClock += delta;
            const timer = formatTime(elapsed);
            if (ui.timer.textContent !== timer) ui.timer.textContent = timer;

            for (const patrol of this.patrols) {
                const sweep = (1 - Math.cos(this.runClock * Math.PI * 2 / patrol.period)) / 2;
                const x = Phaser.Math.Linear(patrol.lo, patrol.hi, sweep);
                patrol.icon.x = x;
                patrol.sensor.x = x;
                patrol.sensor.body.updateFromGameObject();
            }

            const p = this.pilot;
            const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
            const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
            const grounded = p.body.blocked.down;

            this.coyote = grounded ? 85 : Math.max(0, this.coyote - delta);
            this.jumpBuffer = this.jumpQueued ? 115 : Math.max(0, this.jumpBuffer - delta);
            if (this.coyote && this.jumpBuffer) {
                p.setVelocityY(-540);
                this.coyote = this.jumpBuffer = 0;
                this.burst(p.x, p.y + 18, this.accent, 6);
                tone([310]);
            } else if (this.dropQueued && !grounded) {
                p.setVelocityY(Math.max(540, p.body.velocity.y));
                this.coyote = this.jumpBuffer = 0;
                this.burst(p.x, p.y, this.accent, 7);
            }
            this.jumpQueued = this.dropQueued = false;

            const direction = Number(right) - Number(left);
            p.setVelocityX(direction * 262);
            p.x = Phaser.Math.Clamp(p.x, 12, width - 12);
            if (direction) p.setFlipX(direction < 0);
            if (grounded && direction) p.play(`walk-${skin}`, true);
            else {
                p.anims.stop();
                p.setFrame(grounded ? 4 : 7);
            }

            if (p.y > height + 45) this.crash('You fell into the ravine.');
        }

        pauseRun() {
            state = 'paused';
            this.physics.pause();
            this.pilot.anims.pause();
            showOverlay('CIRCUIT PAUSED', 'Paused', 'The run clock is stopped.', 'Resume', () => startPlaying(this));
        }

        collect(sensor, star) {
            if (state !== 'playing' || star.collected) return;
            star.collected = true;
            sensor.body.enable = false;
            star.icon.setVisible(false);
            this.collected++;
            this.burst(star.x, star.y, this.gold, 17);
            this.gateOpen = this.collected === this.liveStars.length;
            if (this.gateOpen) {
                this.burst(this.gate.x, this.gate.y, this.accent, 32);
                if (!reducedMotion) this.cameras.main.flash(250, 111, 199, 222, true);
                tone([523, 659, 784, 1047]);
            } else tone([520 + this.collected * 70, 680 + this.collected * 70]);
            updateHud(this.level, this.collected,
                this.gateOpen ? 'Gate online. Enter the portal.' : this.level.route);
        }

        enterGate() {
            if (state !== 'playing') return;
            if (!this.gateOpen) {
                if (!this.gateHint) {
                    ui.objective.textContent = 'Gate locked. Collect the remaining stars.';
                    this.gateHint = true;
                }
                return;
            }
            state = 'clear';
            this.physics.pause();
            this.pilot.anims.pause();
            tone([659, 880, 1109]);
            if (stage + 1 < LEVELS.length) {
                showOverlay('SECTOR COMPLETE', this.level.name, LEVELS[stage + 1].route,
                    'Next sector', () => restartAt(this, stage + 1));
                return;
            }
            const record = !best || elapsed < best;
            if (record) {
                best = elapsed;
                savePreference('best', best);
                updatePreferences();
            }
            showOverlay(record ? 'NEW PERSONAL BEST' : 'CIRCUIT COMPLETE', 'Circuit cleared',
                `Run time: ${formatTime(elapsed)} · Retries: ${retries}`, 'Run again', () => {
                    elapsed = retries = 0;
                    restartAt(this, 0);
                });
        }

        crash(message) {
            if (state !== 'playing') return;
            state = 'crash';
            retries++;
            ui.retries.textContent = `RETRIES ${retries}`;
            this.physics.pause();
            this.pilot.anims.stop();
            this.pilot.setTint(0xff9ebe);
            this.burst(this.pilot.x, Math.min(this.pilot.y, height - 12), 0xff779d, 25);
            if (!reducedMotion) this.cameras.main.shake(170, .005);
            tone([310, 196]);
            showOverlay('SECTOR RETRY', 'Pilot down', `${message} Retry this sector; your run time carries over.`,
                'Retry sector', () => restartAt(this, stage));
        }

        burst(x, y, color, count) {
            if (reducedMotion) return;
            for (let i = 0; i < count; i++) {
                const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
                const speed = Phaser.Math.Between(34, 145);
                this.particles.push({ x, y, dx: Math.cos(a) * speed, dy: Math.sin(a) * speed, color, life: .62 });
            }
        }

        paintEffects(time, delta) {
            if (!this.decor) return;
            const t = reducedMotion ? 0 : time / 1000;
            const g = this.decor.clear();
            for (const [x, y, phase] of this.motes) {
                g.fillStyle(this.accent, .15 + .13 * Math.sin(t * 1.6 + phase));
                g.fillCircle(x, (y + height - (t * 6 % height)) % height, 1.3);
            }

            // Pickups fill the sector constellation in the sky and wake the portal.
            const cx = 480;
            const cy = 67;
            const points = this.liveStars.map((_, i) => [cx + (i - (this.liveStars.length - 1) / 2) * 23, cy + Math.sin(i * 1.15) * 11]);
            for (let i = 1; i < points.length; i++) {
                const lit = i < this.collected;
                g.lineStyle(1, this.accent, lit ? .72 : .17);
                g.lineBetween(...points[i - 1], ...points[i]);
            }
            points.forEach(([x, y], i) => {
                const lit = i < this.collected;
                if (lit) g.fillStyle(this.accent, .19).fillCircle(x, y, 8);
                g.fillStyle(lit ? 0xf6ffff : this.accent, lit ? 1 : .24).fillCircle(x, y, lit ? 3 : 2);
            });

            for (const star of this.liveStars) {
                if (star.collected) continue;
                const y = star.y + Math.sin(t * 3 + star.i) * 3;
                star.icon.y = y;
                g.fillStyle(this.gold, .12).fillCircle(star.x, y, 18);
                g.lineStyle(1, this.gold, .28).strokeCircle(star.x, y, 19 + Math.sin(t * 3 + star.i) * 2);
            }

            for (const { lo, hi, y, icon } of this.patrols) {
                g.lineStyle(1, 0xff6c99, .32).lineBetween(lo, y, hi, y);
                g.fillStyle(0xff527e, .19).fillCircle(icon.x, y, 19);
                g.lineStyle(1, 0xff8bab, .72).strokeCircle(icon.x, y, 17);
            }

            const { x, y } = this.gate;
            const bright = this.gateOpen;
            const ring = bright ? 0x8fffe7 : this.accent;
            g.fillStyle(ring, bright ? .14 : .04).fillEllipse(x, y, 82, 105);
            g.fillStyle(bright ? 0x2d6d75 : 0x1b253c, .87).fillEllipse(x, y, 47, 72);
            g.lineStyle(3, ring, bright ? .97 : .42).strokeEllipse(x, y, 55, 81);
            g.lineStyle(1, ring, bright ? .7 : .22).strokeEllipse(x, y, 69, 92);
            for (let i = 0; i < 7; i++) {
                const a = i * Math.PI * 2 / 7 + t * (bright ? 1.1 : .16);
                g.fillStyle(ring, bright ? .94 : .35).fillCircle(x + Math.cos(a) * 34, y + Math.sin(a) * 46, bright ? 2.4 : 1.3);
            }
            g.fillStyle(ring, .94);
            if (bright) g.fillTriangle(x - 5, y - 9, x + 7, y, x - 5, y + 9);
            else g.fillRoundedRect(x - 6, y - 3, 12, 9, 2).lineStyle(2, ring, .94).strokeCircle(x, y - 4, 4);

            this.bursts.clear();
            const seconds = delta / 1000;
            this.particles = this.particles.filter(p => {
                p.life -= seconds;
                if (p.life <= 0) return false;
                p.x += p.dx * seconds;
                p.y += p.dy * seconds;
                p.dy += 135 * seconds;
                this.bursts.fillStyle(p.color, p.life / .62).fillRect(p.x, p.y, 3, 3);
                return true;
            });
        }
    }

    new Phaser.Game({
        type: Phaser.AUTO,
        width, height,
        parent: 'game',
        pixelArt: true,
        physics: { default: 'arcade', arcade: { gravity: { y: 1120 } } },
        scene: Circuit
    });
})();
