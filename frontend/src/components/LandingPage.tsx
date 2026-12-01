import { useEffect, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import BrandLink from "./BrandLink";
import Icon from "./Icon";
import ThemeToggle from "./ThemeToggle";

const features = [
  {
    icon: "file" as const,
    title: "Smart PDF Analysis",
    description: "Upload a research PDF and get its pages prepared for focused, document-aware questions.",
  },
  {
    icon: "spark" as const,
    title: "AI-Powered Answers",
    description: "Ask in plain language and receive responses grounded in relevant passages from your paper.",
  },
  {
    icon: "book" as const,
    title: "Semantic Search",
    description: "Find related ideas by meaning, not just exact keyword matches.",
  },
  {
    icon: "check" as const,
    title: "Instant Insights",
    description: "Review the supporting excerpts and page references alongside every answer.",
  },
];

const steps = [
  {
    number: "01",
    title: "Bring a paper",
    description: "Upload a text-based PDF to your private workspace. Scholar checks and indexes its pages.",
  },
  {
    number: "02",
    title: "Ask what matters",
    description: "Search for a method, finding, definition, or question in your own words.",
  },
  {
    number: "03",
    title: "Explore the evidence",
    description: "Read a grounded answer with source excerpts and page references—or a clear note when evidence is insufficient.",
  },
];

function FeatureTile({
  icon,
  title,
  description,
  delay,
}: {
  icon: (typeof features)[number]["icon"];
  title: string;
  description: string;
  delay: number;
}) {
  function tilt(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    event.currentTarget.style.setProperty("--tile-rotate-x", `${-y * 6}deg`);
    event.currentTarget.style.setProperty("--tile-rotate-y", `${x * 7}deg`);
  }

  function resetTilt(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.setProperty("--tile-rotate-x", "0deg");
    event.currentTarget.style.setProperty("--tile-rotate-y", "0deg");
  }

  return (
    <article
      className="hero-feature-tile"
      style={{ animationDelay: `${delay}ms` }}
      onPointerMove={tilt}
      onPointerLeave={resetTilt}
    >
      <span className="feature-tile-icon"><Icon name={icon} size={17} /></span>
      <span className="feature-tile-copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      <span className="feature-tile-glint" aria-hidden="true" />
    </article>
  );
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  function closeMenu() {
    setMenuOpen(false);
  }

  useEffect(() => {
    let animationFrame = 0;
    const updateProgress = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
        const progress = scrollableHeight > 0
          ? Math.round((window.scrollY / scrollableHeight) * 100)
          : 0;
        setScrollProgress(Math.min(100, Math.max(0, progress)));
      });
    };

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to content</a>
      <div
        className="scroll-progress"
        role="progressbar"
        aria-label="Page scroll progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={scrollProgress}
      >
        <span style={{ width: `${scrollProgress}%` }} />
      </div>
      <div className="landing-ambient landing-ambient-one" aria-hidden="true" />
      <div className="landing-ambient landing-ambient-two" aria-hidden="true" />
      <header className="landing-header">
        <div className="landing-header-inner">
          <BrandLink className="landing-brand" onClick={closeMenu}>
            <span className="landing-brand-mark">S</span>
            <span>scholar<span className="brand-period">.</span></span>
          </BrandLink>
          <nav id="landing-navigation" className={`landing-navigation${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
            <div className="landing-nav-links">
              <Link to="/" onClick={closeMenu}>Home</Link>
              <Link to="/fleet" onClick={closeMenu}>Fleet demo</Link>
              <a href="#features" onClick={closeMenu}>Features</a>
              <a href="#how-it-works" onClick={closeMenu}>How It Works</a>
            </div>
            <div className="landing-nav-actions">
              <Link className="landing-login-link" to="/login" onClick={closeMenu}>Login</Link>
              <Link className="landing-button landing-button-primary landing-nav-cta" to="/signup" onClick={closeMenu}>
                Get Started <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </nav>
          <div className="landing-header-controls">
            <ThemeToggle className="theme-toggle-landing" />
            <button
              className="landing-menu-toggle"
              type="button"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="landing-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span /><span />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="landing-kicker"><span className="kicker-pulse" /> A CLEARER WAY TO READ</div>
            <h1>Your Academic Documents.<br /><span>One Intelligent Assistant.</span></h1>
            <p className="landing-hero-description">
              Explore research PDFs with answers grounded in the document, relevant page excerpts, and semantic search that follows your questions.
            </p>
            <div className="landing-hero-actions">
              <Link className="landing-button landing-button-primary" to="/signup">
                Start exploring <span aria-hidden="true">↗</span>
              </Link>
              <a className="landing-button landing-button-quiet" href="#how-it-works">
                See how it works <span aria-hidden="true">↓</span>
              </a>
            </div>
            <div className="landing-hero-proof">
              <span className="proof-icon"><Icon name="check" size={14} /></span>
              Answers with page references
              <span className="proof-divider" />
              Text-based PDFs
            </div>
          </div>

          <div className="landing-hero-visual" aria-label="Scholar features" role="group">
            <div className="hero-orbit hero-orbit-outer" aria-hidden="true" />
            <div className="hero-orbit hero-orbit-inner" aria-hidden="true" />
            <div className="hero-glass-panel">
              <div className="hero-panel-top">
                <div className="hero-panel-brand"><span className="panel-brand-mark"><Icon name="spark" size={13} /></span> scholar</div>
                <span className="hero-panel-status"><i /> WORKSPACE PREVIEW</span>
              </div>
              <div className="hero-paper-row">
                <span className="hero-paper-icon"><Icon name="file" size={18} /></span>
                <span><strong>your-research-paper.pdf</strong><small>PDF · Indexed for this session</small></span>
                <Icon name="check" size={15} />
              </div>
              <div className="hero-question">
                <span className="hero-chat-label">YOUR QUESTION</span>
                <p>What were the key findings?</p>
              </div>
              <div className="hero-answer">
                <span className="hero-answer-icon"><Icon name="spark" size={13} /></span>
                <span className="hero-answer-copy">
                  <strong>A GROUNDED ANSWER</strong>
                  <span>Answers are built from the relevant passages in your paper.</span>
                </span>
              </div>
              <div className="hero-citation">
                <span className="citation-mark" />
                <span><strong>RETRIEVED SOURCE</strong><small>Page references and excerpts appear with answers.</small></span>
                <span className="citation-score">SOURCE</span>
              </div>
              <div className="hero-panel-input"><span>Ask about your paper…</span><span className="hero-send"><Icon name="arrow" size={13} /></span></div>
            </div>
            <div className="hero-feature-grid">
              {features.map((feature, index) => (
                <FeatureTile key={feature.title} {...feature} delay={160 + index * 100} />
              ))}
            </div>
            <div className="hero-visual-note"><span className="visual-note-dot" /> ILLUSTRATIVE WORKSPACE PREVIEW</div>
          </div>
          <a className="landing-scroll-cue" href="#features" aria-label="Scroll to features"><span /> SCROLL TO EXPLORE</a>
        </section>

        <section className="landing-features landing-section" id="features">
          <div className="landing-section-heading">
            <span className="landing-kicker"><span className="kicker-pulse" /> MADE FOR DEEPER READING</span>
            <h2>Less searching.<br /><span>More understanding.</span></h2>
            <p>Move from a dense paper to the passages and answers you need—without losing sight of the source.</p>
          </div>
          <div className="landing-feature-cards">
            {features.map((feature, index) => (
              <article className="landing-feature-card" key={feature.title} style={{ animationDelay: `${index * 75}ms` }}>
                <span className="landing-feature-icon"><Icon name={feature.icon} size={20} /></span>
                <span className="landing-card-index">0{index + 1}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="landing-card-line" />
              </article>
            ))}
          </div>
          <p className="landing-honesty-note">
            <Icon name="check" size={15} />
            Scholar cites retrieved pages and excerpts; verify important conclusions against the original paper.
          </p>
        </section>

        <section className="landing-how landing-section" id="how-it-works">
          <div className="landing-how-intro">
            <span className="landing-kicker"><span className="kicker-pulse" /> A SIMPLE RESEARCH FLOW</span>
            <h2>From paper<br />to perspective.</h2>
            <p>Bring one paper into focus with a workflow designed to keep answers connected to evidence.</p>
          </div>
          <div className="landing-steps">
            {steps.map((step) => (
              <article className="landing-step" key={step.number}>
                <span className="landing-step-number">{step.number}</span>
                <div><h3>{step.title}</h3><p>{step.description}</p></div>
                <Icon name="arrow" size={17} />
              </article>
            ))}
          </div>
        </section>

        <section className="landing-final-cta">
          <div className="cta-halo" aria-hidden="true" />
          <span className="landing-kicker"><span className="kicker-pulse" /> YOUR NEXT PAPER IS READY</span>
          <h2>Make room for<br /><span>clearer thinking.</span></h2>
          <p>Ask better questions of the research you already have.</p>
          <Link className="landing-button landing-button-primary" to="/signup">
            Get started with Scholar <span aria-hidden="true">↗</span>
          </Link>
          <span className="cta-footnote">Text-based PDFs · Page-linked sources · Evidence-first answers</span>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-brand">
          <BrandLink className="landing-brand">
            <span className="landing-brand-mark">S</span>
            <span>scholar<span className="brand-period">.</span></span>
          </BrandLink>
          <p>A thoughtful reading partner for academic research.</p>
        </div>
        <nav className="landing-footer-links" aria-label="Footer navigation">
          <span className="footer-column-title">EXPLORE</span>
          <Link to="/">Home</Link>
          <a href="#features">Features</a>
          <a href="#how-it-works">How It Works</a>
          <Link to="/login">Login</Link>
          <Link to="/signup">Get Started</Link>
          <Link to="/fleet">Fleet demo</Link>
        </nav>
        <div className="landing-footer-contact">
          <span className="footer-column-title">CONTACT US</span>
          <a href="mailto:medikhari@gmail.com">medikhari@gmail.com</a>
          <a href="tel:+19408437733">+1 940 843 7733</a>
        </div>
        <div className="landing-copyright">© {new Date().getFullYear()} Scholar. All rights reserved.</div>
      </footer>
    </div>
  );
}
