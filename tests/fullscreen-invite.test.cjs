const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../themes/portfolio-theme/layouts/_partials/fullscreen-invite.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1].replace(/\{\{.*?\}\}/, '"example.com"');
function setup(stored, shared, supported = true) {
  const window = {}, timers = [], events = new Map(), screens = [];
  let gone = 0, lifted = 0, asked = 0;
  function element() {
    const listeners = new Map(), classes = new Set();
    return {
      listeners, classes, children: [], style: {},
      classList: { add(c) { classes.add(c); if (c === 'fs-gone') gone++; if (c === 'fs-lift') lifted++; }, remove(c) { classes.delete(c); } },
      addEventListener(type, callback) { listeners.set(type, callback); },
      appendChild(child) { this.children.push(child); }, remove() {}, focus() {}, contains() { return false; }
    };
  }
  const document = {
    cookie: 'fs-invite=' + shared, fullscreenEnabled: supported, readyState: 'complete',
    documentElement: { requestFullscreen() { asked++; } },
    getElementById() { return null; },
    body: { appendChild(el) { screens.push(el); } },
    createElement: element,
    addEventListener(type, callback) { events.set(type, callback); },
    removeEventListener(type) { events.delete(type); }
  };
  vm.runInNewContext(source, { window, document, location: { hostname:'example.com' },
    sessionStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } },
    requestAnimationFrame(fn) { fn(); }, setTimeout(fn, delay) { timers.push({ fn, delay }); }, clearTimeout() {} });
  return { window, events, screens,
    run(delay) { timers.splice(0).forEach(t => { if (delay === undefined || t.delay === delay) t.fn(); else timers.push(t); }); },
    gone: () => gone, lifted: () => lifted, asked: () => asked, stored: () => stored };
}
// Already shown this session (the shared cookie says so): nothing.
let test = setup('pending', 'shown');
test.run(700);
assert.equal(test.screens.length, 0);
assert.equal(test.window.fsInviteDue(), false);
// Pending, no logo door: one black screen, however many times the door asks; a click on the black goes on without full screen.
test = setup('pending', 'pending');
test.window.fsInviteWait();
test.window.fsInviteWait();
test.run(700);
assert.equal(test.screens.length, 1);
assert.equal(test.screens[0].className, 'fs-from-page', 'without the logo door the black fades in over the page');
test.screens[0].listeners.get('click')();
assert.equal(test.gone(), 1);
assert.equal(test.asked(), 0);
test.run(); test.run();
assert.equal(test.lifted(), 1);
assert.equal(test.stored(), 'shown');
// Can't go full screen: never offered, and the logo door is not held.
test = setup('pending', 'pending', false);
assert.equal(test.window.fsInviteDue(), false);
test.run(700);
assert.equal(test.screens.length, 0);
// The logo door hands over: due once, the screen starts black, a click on the message asks for full screen, then the lift calls back.
test = setup('pending', 'pending');
assert.equal(test.window.fsInviteDue(), true);
let liftMs = null;
assert.equal(test.window.fsInviteStage(ms => { liftMs = ms; }), true);
assert.equal(test.window.fsInviteDue(), false);
assert.equal(test.screens.length, 1);
assert.equal(test.screens[0].className, undefined);
const message = test.screens[0].children[0];
message.listeners.get('click')({ stopPropagation() {} });
assert.equal(test.asked(), 1);
assert.equal(liftMs, null, 'the black waits for the message to dissolve');
test.run(); test.run();
assert.equal(liftMs, 3200, 'after a click into full screen the black is gone two seconds later (Louis #16007): 0.6 x 1 s + 1.4 s');
assert.match(test.screens[0].style.transition, /3200ms/);
assert.match(message.style.transition, /3400ms/, 'and the message dissolves one second slower');
test.run(700);
assert.equal(test.screens.length, 1, 'the poll does not show it twice');
// Waiting: the message goes by itself after it has arrived and held 6 s; no full screen.
test = setup('pending', 'pending');
test.window.fsInviteStage(() => {});
test.run(0);
assert.equal(test.gone(), 0);
test.run(6600);
assert.equal(test.gone(), 0);
test.run(8600);
assert.equal(test.gone(), 1);
assert.equal(test.asked(), 0);
// Escape (or a click on the black) before the message has come: it goes, and the late entrance doesn't bring it back (Ilo, PR #44).
test = setup('pending', 'pending');
let focused = 0;
test.window.fsInviteStage(() => {});
test.screens[0].children[0].focus = () => { focused++; };
test.events.get('keydown')({ key: 'Escape' });
assert.equal(test.gone(), 1);
test.run(); test.run(); test.run();
assert.equal(test.screens[0].classes.has('fs-shown'), false);
assert.equal(focused, 0);
assert.equal(test.gone(), 1);
console.log('fullscreen screen: all checks passed');
