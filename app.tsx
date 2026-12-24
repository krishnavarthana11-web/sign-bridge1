import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Globe2,
  Hand,
  Heart,
  LockKeyhole,
  Mic,
  Moon,
  Play,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { findPhrase, phrasebook, type Phrase } from "./lib/phrasebook";
import { savePhraseSession, supabase, track } from "./lib/integrations";

const ActivityChart = lazy(() => import("./components/activity-chart"));
const categories = ["All phrases", "Everyday", "Essential", "Getting around"] as const;
const emailSchema = z.object({ email: z.string().email("Enter a valid email address") });
type EmailValues = z.infer<typeof emailSchema>;

export default function App() {
  const [phrase, setPhrase] = useState<Phrase>(phrasebook[0]);
  const [input, setInput] = useState("");
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>("All phrases");
  const [cameraOn, setCameraOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(1284);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
  });

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3400);
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) notify("Could not check your session. Please try again.");
      setUserEmail(data.session?.user.email ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!cameraOn) {
      cameraStream.current?.getTracks().forEach((trackItem) => trackItem.stop());
      cameraStream.current = null;
      return;
    }
    let active = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      notify("Camera access isn't available in this browser.");
      setCameraOn(false);
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((trackItem) => trackItem.stop());
          return;
        }
        cameraStream.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        if (active) {
          setCameraOn(false);
          notify("Camera permission was not granted. You can still explore the phrasebook.");
        }
      });
    return () => {
      active = false;
      cameraStream.current?.getTracks().forEach((trackItem) => trackItem.stop());
      cameraStream.current = null;
    };
  }, [cameraOn]);

  useEffect(() => () => {
    recognitionRef.current?.stop();
    cameraStream.current?.getTracks().forEach((trackItem) => trackItem.stop());
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !userEmail) return;
    let alive = true;
    client.from("bridge_sessions").select("*", { count: "exact", head: true })
      .then(({ count, error }) => {
        if (error) notify("Could not load your saved activity.");
        else if (alive && count !== null) setSavedCount(count);
      });
    const channel = client.channel("bridge-sessions-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bridge_sessions" }, () => {
        setSavedCount((count) => count + 1);
      })
      .subscribe();
    return () => {
      alive = false;
      void client.removeChannel(channel);
    };
  }, [userEmail]);

  function showPhrase(nextPhrase: Phrase, source: string) {
    setPhrase(nextPhrase);
    track("phrase_selected", { phrase: nextPhrase.id, source });
  }

  async function translateText(text = input) {
    const nextPhrase = findPhrase(text);
    if (!nextPhrase) {
      notify("That phrase isn't in this demo phrasebook yet. Try “Hello”, “Thank you” or “I need help”.");
      track("phrase_not_found");
      return;
    }
    setInput(text);
    showPhrase(nextPhrase, "translator");
    try {
      await savePhraseSession(text, nextPhrase.id);
    } catch {
      notify("Phrase shown, but it couldn't be synced. Check your connection and try again.");
      return;
    }
    notify(`Showing the phrase guide for “${nextPhrase.title}”.`);
  }

  function startVoiceInput() {
    const SpeechRecognitionConstructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) {
      notify("Voice input isn't supported here. Type a phrase instead.");
      return;
    }
    const recognition = new SpeechRecognitionConstructor();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        setListening(false);
        track("voice_input_received");
        void translateText(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      notify("We couldn't hear that. Please try again or type your phrase.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      notify("Voice input couldn't start. Please try again.");
    }
  }

  function speakPhrase() {
    if (!("speechSynthesis" in window)) {
      notify("Audio playback isn't available in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(phrase.title));
    track("phrase_spoken", { phrase: phrase.id });
  }

  async function signInWithEmail(values: EmailValues) {
    if (!supabase) {
      notify("Add your Supabase URL and anon key to enable sign-in.");
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({ email: values.email });
    if (error) {
      notify(error.message);
      return;
    }
    notify("Check your inbox for a secure sign-in link.");
    setAuthOpen(false);
  }

  async function signInWithGoogle() {
    if (!supabase) {
      notify("Add your Supabase URL and anon key to enable sign-in.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) notify(error.message);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) notify("Could not sign out. Please try again.");
    else notify("You have been signed out.");
  }

  async function copyPhrase() {
    if (!navigator.clipboard) {
      notify("Copy isn't available in this browser.");
      return;
    }
    try {
      await navigator.clipboard.writeText(phrase.title);
      notify("Phrase copied.");
    } catch {
      notify("Could not copy the phrase. Please select and copy it instead.");
    }
  }

  const visiblePhrases = phrasebook.filter((item) => activeCategory === "All phrases" || item.category === activeCategory);

  return (
    <div className={`app-shell${darkMode ? " dark" : ""}`}>
      <header className="topbar">
        <a className="brand" href="#" aria-label="SignBridge home">
          <span className="brand-mark"><Hand size={21} strokeWidth={2.2} /></span>
          <span>sign<span className="brand-light">bridge</span></span>
          <span className="beta-tag">BETA</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a className="nav-link active" href="#bridge">The bridge</a>
          <a className="nav-link" href="#phrasebook">Phrasebook</a>
          <a className="nav-link" href="#impact">Our impact</a>
        </nav>
        <div className="top-actions">
          <button className="icon-button theme-toggle" aria-label={darkMode ? "Use light theme" : "Use dark theme"} onClick={() => setDarkMode(!darkMode)}>
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {userEmail ? (
            <button className="profile-button" onClick={() => void signOut()} title="Sign out">
              <span className="avatar">{userEmail.slice(0, 1).toUpperCase()}</span><span className="profile-email">{userEmail}</span><ChevronDown size={15} />
            </button>
          ) : (
            <button className="signin-button" onClick={() => setAuthOpen(true)}><LockKeyhole size={15} /> Sign in</button>
          )}
        </div>
      </header>

      <main>
        <section className="hero" id="bridge">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> COMMUNICATION, WITHOUT BARRIERS</div>
            <h1>Make every<br /><span>conversation</span> count.</h1>
            <p className="hero-description">A little understanding goes a long way. Start with a phrase, and meet each other halfway.</p>
            <div className="hero-meta">
              <div className="avatar-stack" aria-hidden="true"><span>👩🏽</span><span>🧑🏻</span><span>👨🏾</span><i>+</i></div>
              <span>Built for <strong>more ways to connect</strong></span>
              <span className="meta-divider" />
              <span className="india-label"><Globe2 size={14} /> Made for India</span>
            </div>
            <div className="hero-actions">
              <a className="primary-button" href="#translator">Try the bridge <ArrowRight size={17} /></a>
              <button className="text-button" onClick={() => setOnboardingOpen(true)}><Play size={14} fill="currentColor" /> How it works</button>
            </div>
          </div>
          <div className="hero-art" aria-label="Illustration of two people communicating">
            <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
            <span className="art-sparkle sparkle-a">✳</span><span className="art-sparkle sparkle-b">✳</span>
            <div className="art-card note-card"><span className="note-icon"><AudioLines size={17} /></span><span><b>“Thank you”</b><small>A phrase that brings us closer</small></span><Check className="note-check" size={17} /></div>
            <div className="portrait portrait-left"><div className="portrait-hair" /><div className="portrait-face">😊</div><div className="portrait-body left-body"><span>👋🏽</span></div></div>
            <div className="portrait portrait-right"><div className="portrait-hair" /><div className="portrait-face">🙂</div><div className="portrait-body right-body"><span>🤟🏽</span></div></div>
            <div className="floating-label label-left"><span className="label-dot" /> Hello there!</div>
            <div className="floating-label label-right"><Heart size={13} fill="currentColor" /> Understood</div>
            <div className="art-bottom-label"><span>DIFFERENT LANGUAGES.</span><span className="label-amp">&nbsp;ONE HUMAN MOMENT.</span></div>
          </div>
        </section>

        <section className="workspace-section" id="translator">
          <div className="section-heading">
            <div><div className="eyebrow section-eyebrow">YOUR FIRST CONVERSATION</div><h2>Let's find the right words.</h2></div>
            <div className="privacy-note"><ShieldCheck size={16} /><span>No camera upload.<br /><small>Signed-in phrases sync to your account</small></span></div>
          </div>

          <div className="translator-grid">
            <motion.div className="translator-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
              <div className="card-overline"><span className="step-number">01</span><span>START WITH A PHRASE</span><span className="powered-label"><Sparkles size={13} /> Phrase guide</span></div>
              <div className="input-title">What would you like to say?</div>
              <label className="sr-only" htmlFor="phrase-input">Type a phrase to find its sign guide</label>
              <div className="phrase-input-wrap">
                <input id="phrase-input" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void translateText(); }} placeholder="Try “Hello” or “I need help”" />
                <button className={`mic-button${listening ? " listening" : ""}`} onClick={startVoiceInput} aria-label={listening ? "Listening" : "Speak your phrase"} title="Speak your phrase"><Mic size={18} /></button>
              </div>
              <div className="input-helper"><span><span className="live-dot" /> {listening ? "Listening… say a phrase" : "Type or use your voice"}</span><span>English · India</span></div>
              <div className="quick-prompts"><span>TRY:</span>{["Hello", "Thank you", "I need help"].map((item) => <button key={item} onClick={() => { setInput(item); void translateText(item); }}>{item} <ArrowDownRight size={12} /></button>)}</div>
              <button className="translate-button" onClick={() => void translateText()}><span>Show me the sign</span><ArrowRight size={17} /></button>
              <div className="transparency-note"><CircleHelp size={13} /> Phrasebook demo · not a live sign-language interpreter</div>
            </motion.div>

            <motion.div className="sign-result-card" key={phrase.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <div className="card-overline result-overline"><span className="step-number">02</span><span>LEARN IT TOGETHER</span><button className="sound-button" onClick={speakPhrase} aria-label="Hear phrase spoken aloud"><Volume2 size={17} /></button></div>
              <div className="result-content">
                <div className="result-illustration" aria-hidden="true"><div className="illustration-halo" /><span>{phrase.icon}</span><div className="motion-trail trail-one" /><div className="motion-trail trail-two" /><span className="result-sparkle">✳</span></div>
                <div className="result-copy">
                  <span className="result-category">{phrase.category} · starter phrase</span>
                  <h3>{phrase.title}</h3>
                  <p>{phrase.description}</p>
                </div>
              </div>
              <div className="instruction-strip"><span className="instruction-icon"><Hand size={17} /></span><span><b>Practice together</b><small>Verified sign demonstration to be added with ISL community review.</small></span><button aria-label="More phrase details" onClick={() => notify("Verified sign videos can be added after community review.")}><ArrowRight size={17} /></button></div>
              <div className="result-footer"><span><span className="guide-check"><Check size={11} /></span> Community review needed</span><button onClick={() => void copyPhrase()}>Copy phrase</button></div>
            </motion.div>
          </div>
        </section>

        <section className="phrasebook-section" id="phrasebook">
          <div className="section-heading phrasebook-heading">
            <div><div className="eyebrow section-eyebrow">A FEW GOOD WORDS</div><h2>Small phrases. Big difference.</h2><p className="subheading">A starter set of everyday moments to practice together.</p></div>
            <button className="browse-button" onClick={() => { setActiveCategory("All phrases"); document.getElementById("phrase-list")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>Browse all phrases <ArrowRight size={16} /></button>
          </div>
          <div className="category-tabs" role="tablist" aria-label="Filter phrasebook">
            {categories.map((category) => <button key={category} className={category === activeCategory ? "category-tab selected" : "category-tab"} role="tab" aria-selected={category === activeCategory} onClick={() => setActiveCategory(category)}>{category}</button>)}
          </div>
          <div className="phrase-list" id="phrase-list">
            {visiblePhrases.slice(0, 4).map((item) => (
              <button className={`phrase-tile${item.id === phrase.id ? " current" : ""}`} key={item.id} onClick={() => { showPhrase(item, "phrasebook"); setInput(item.title); document.getElementById("translator")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
                <span className="tile-icon">{item.icon}</span><span className="tile-text"><b>{item.title}</b><small>{item.category}</small></span><span className="tile-arrow"><ArrowRight size={16} /></span>
              </button>
            ))}
            <button className="suggest-tile" onClick={() => notify("Phrase suggestions are coming soon. Tell us what would help you most.")}><span className="suggest-plus"><Plus size={19} /></span><span><b>Have a phrase in mind?</b><small>Help us grow this collection</small></span><ArrowRight className="suggest-arrow" size={16} /></button>
          </div>
        </section>

        <section className="impact-section" id="impact">
          <div className="impact-title"><div className="eyebrow section-eyebrow">A MORE CONNECTED EVERYDAY</div><h2>Every conversation<br />is a little more possible.</h2><p>We’re starting small, listening closely, and building a bridge together.</p><button className="impact-link" onClick={() => setOnboardingOpen(true)}>Our approach <ArrowRight size={15} /></button></div>
          <div className="impact-dashboard">
            <div className="dashboard-top"><span><span className="live-dot" /> COMMUNITY SNAPSHOT</span><span className="demo-label">DEMO DATA</span></div>
            <div className="metric-row">
              <div className="metric"><span className="metric-icon peach"><Users size={17} /></span><div><b>{savedCount.toLocaleString()}</b><small>practice moments</small></div><span className="metric-change"><ArrowDownRight size={13} /> growing</span></div>
              <div className="metric"><span className="metric-icon mint"><BookOpen size={17} /></span><div><b>{phrasebook.length}</b><small>starter phrases</small></div><span className="metric-change neutral">and counting</span></div>
            </div>
            <div className="chart-header"><span>Practice moments this week</span><span>THIS WEEK <ChevronDown size={13} /></span></div>
            <div className="chart-wrap">
              <Suspense fallback={<div className="chart-loading" aria-label="Loading chart" />}>
                <ActivityChart />
              </Suspense>
            </div>
            <div className="chart-footnote"><Clock3 size={13} /> Activity is illustrative demo data</div>
          </div>
        </section>

        <section className="camera-section">
          <div className="camera-copy"><span className="camera-kicker"><Settings2 size={14} /> BUILT FOR CONVERSATION</span><h2>Listening is just<br />the beginning.</h2><p>We’re exploring ways to make face-to-face conversations feel more natural. Camera preview stays on your device.</p><button className={`camera-toggle${cameraOn ? " active" : ""}`} onClick={() => { setCameraOn(!cameraOn); track("camera_preview_toggled", { enabled: !cameraOn }); }}>{cameraOn ? "Turn camera off" : "Try camera preview"} <ArrowRight size={15} /></button></div>
          <div className={`camera-preview${cameraOn ? " is-live" : ""}`}>
            <video ref={videoRef} autoPlay playsInline muted aria-label="Your camera preview" />
            {!cameraOn && <div className="camera-placeholder"><div className="camera-placeholder-icon"><Hand size={29} /></div><span>Your camera preview lives here</span><small>No recording. No sign recognition yet.</small></div>}
            {cameraOn && <span className="camera-live"><span className="live-dot" /> CAMERA ON</span>}
          </div>
        </section>
      </main>

      <footer className="footer"><a className="brand footer-brand" href="#"><span className="brand-mark"><Hand size={18} /></span><span>sign<span className="brand-light">bridge</span></span></a><span>Made with care, for conversations that matter.</span><div><button onClick={() => setOnboardingOpen(true)}>About</button><button onClick={() => notify("Privacy: camera preview stays local. Account data is stored only when Supabase is configured.")}>Privacy</button><button onClick={() => setAuthOpen(true)}>Get in touch</button></div></footer>

      <AnimatePresence>
        {authOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><motion.div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={18} /></button><span className="modal-icon"><Hand size={22} /></span><div className="eyebrow section-eyebrow">YOUR SIGNBRIDGE SPACE</div><h2 id="auth-title">Keep the conversation going.</h2><p>Sign in to save your practice moments and pick up where you left off.</p><form onSubmit={handleSubmit(signInWithEmail)} noValidate><label htmlFor="email">Email address</label><input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} />{errors.email && <span className="form-error">{errors.email.message}</span>}<button className="translate-button auth-submit" disabled={isSubmitting}>{isSubmitting ? "Sending link…" : "Continue with email"} <ArrowRight size={16} /></button></form><div className="auth-divider"><span />OR<span /></div><button className="google-button" onClick={() => void signInWithGoogle()}><span className="google-g">G</span> Continue with Google</button><small className="auth-footnote"><ShieldCheck size={13} /> Secure sign-in · your email stays private</small></motion.div></motion.div>}
        {onboardingOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setOnboardingOpen(false); }}><motion.div className="onboarding-modal" role="dialog" aria-modal="true" aria-labelledby="onboarding-title" initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}><button className="modal-close" onClick={() => setOnboardingOpen(false)} aria-label="Close"><X size={18} /></button><div className="eyebrow section-eyebrow">A SIMPLE PLACE TO START</div><h2 id="onboarding-title">A bridge, built one phrase at a time.</h2><div className="onboarding-steps"><div><span>01</span><b>Say what you mean</b><p>Type a phrase or try voice input in English.</p></div><div><span>02</span><b>Learn a phrase guide</b><p>Explore starter phrases and practice side by side.</p></div><div><span>03</span><b>Keep it human</b><p>This prototype is a learning aid, not a replacement for a fluent interpreter.</p></div></div><button className="translate-button" onClick={() => { setOnboardingOpen(false); document.getElementById("translator")?.scrollIntoView({ behavior: "smooth" }); }}>Try a phrase <ArrowRight size={16} /></button></motion.div></motion.div>}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast-message" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><span className="toast-check"><Check size={14} /></span>{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}
