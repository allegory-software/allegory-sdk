<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Cosmin Apreutesei - Independent technical assessments for business
		software</title>
	<meta name="description" content="Independent, plain-English assessments of your
		software, your vendors, and your next big technology decision.">
	<style>

/* page ------------------------------------------------------------------- */

:root {
	--fg: #1a1a1a;
	--fg-dim: #555;
	--bg: #fff;
	--bg-alt: #f5f6f8;
	--accent: #1f4e8c;
	--border: #dde1e6;
}

* { box-sizing: border-box; }

body {
	margin: 0;
	font-family: -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
	font-size: 18px;
	line-height: 1.6;
	color: var(--fg);
	background: var(--bg);
}

.wrap {
	max-width: 760px;
	margin: 0 auto;
	padding: 0 20px;
}

section {
	padding: 56px 0;
	border-top: 1px solid var(--border);
}

h1, h2, h3 { line-height: 1.25; }
h1 { font-size: 40px; margin: 0 0 20px; }
h2 { font-size: 28px; margin: 0 0 24px; color: var(--accent); }
h3 { font-size: 20px; margin: 0 0 12px; }

p { margin: 0 0 16px; }
ul { margin: 0 0 16px; padding-left: 22px; }
a { color: var(--accent); }

.dim { color: var(--fg-dim); }

.button {
	display: inline-block;
	padding: 12px 24px;
	border-radius: 6px;
	background: var(--accent);
	color: #fff;
	font-weight: 600;
	text-decoration: none;
}

/* top bar ---------------------------------------------------------------- */

.top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 16px 0;
}
.top .name { font-weight: 700; }
.top .button { padding: 8px 16px; font-size: 16px; }

/* headline --------------------------------------------------------------- */

.hero { padding: 48px 0 64px; border-top: none; }
.hero .sub { font-size: 20px; color: var(--fg-dim); margin-bottom: 32px; }

/* cards ------------------------------------------------------------------ */

.cards {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 20px;
}

.card {
	padding: 24px;
	border: 1px solid var(--border);
	border-radius: 8px;
	background: var(--bg-alt);
	font-size: 16px;
}
.card ul { padding-left: 18px; }
.card .answer { margin: 0; }

.placeholder {
	border-style: dashed;
	background: var(--bg);
	color: var(--fg-dim);
}

/* steps ------------------------------------------------------------------ */

.steps { padding-left: 22px; }
.steps li { margin-bottom: 12px; }

/* packages --------------------------------------------------------------- */

.packages .price {
	font-size: 24px;
	font-weight: 700;
	color: var(--accent);
	margin-bottom: 4px;
}
.packages .time { color: var(--fg-dim); margin-bottom: 12px; }

.packages-note { margin-top: 24px; }

/* opinions --------------------------------------------------------------- */

.opinions li { margin-bottom: 12px; }

/* about ------------------------------------------------------------------ */

.about {
	display: flex;
	gap: 32px;
	align-items: flex-start;
}
.about img {
	width: 180px;
	height: 180px;
	border-radius: 50%;
	flex-shrink: 0;
}

.timeline {
	width: 100%;
	border-collapse: collapse;
	font-size: 16px;
	margin: 8px 0 24px;
}
.timeline td {
	padding: 8px 12px 8px 0;
	border-bottom: 1px solid var(--border);
	vertical-align: top;
}
.timeline td:first-child { white-space: nowrap; color: var(--fg-dim); }
.timeline td:nth-child(2) { white-space: nowrap; font-weight: 600; }

/* closing ---------------------------------------------------------------- */

.closing { text-align: center; }

footer {
	padding: 32px 0;
	border-top: 1px solid var(--border);
	font-size: 15px;
	color: var(--fg-dim);
	text-align: center;
}
footer a { margin: 0 8px; }

/* phones ----------------------------------------------------------------- */

@media (max-width: 640px) {
	body { font-size: 17px; }
	h1 { font-size: 30px; }
	h2 { font-size: 24px; }
	.cards { grid-template-columns: 1fr; }
	.about { flex-direction: column; align-items: center; }
	.timeline td:nth-child(2) { white-space: normal; }
}

	</style>
</head>
<body>

<div class="wrap">

<!-- top bar ------------------------------------------------------------- -->

<div class="top">
	<span class="name">Cosmin Apreutesei</span>
	<a class="button" href="mailto:cosmin@cosminap.com?subject=Call">Book a call</a>
</div>

<!-- headline ------------------------------------------------------------ -->

<section class="hero">
	<h1>Find out what's really wrong with your software before you spend more on it.</h1>
	<p class="sub">
		I'm Cosmin Apreutesei. For 25 years I've built and maintained business
		software: ERP systems, credit platforms, inventory systems. Now I give
		business owners an independent, plain-English assessment of their systems,
		their vendors, and the big technology decisions in front of them.
	</p>
	<a class="button" href="mailto:cosmin@cosminap.com?subject=Call">
		Book a free 30-minute call</a>
</section>

<!-- scenarios ----------------------------------------------------------- -->

<section>
	<h2>Sound familiar?</h2>
	<div class="cards">

		<div class="card">
			<h3>Every change takes weeks</h3>
			<ul>
				<li>Simple features take weeks and break unrelated things.</li>
				<li>Estimates keep growing.</li>
				<li>You need more developers just to keep things running.</li>
				<li>Your developers keep complaining about the code.</li>
			</ul>
			<p class="answer"><b>I'll tell you</b> whether the problem is the
				architecture, the code, or how the work is organized; whether to
				refactor, rewrite or replace; and what fixing it will cost.</p>
		</div>

		<div class="card">
			<h3>You no longer trust your software vendor</h3>
			<ul>
				<li>Costs keep rising.</li>
				<li>Progress reports look good, but the software doesn't.</li>
				<li>The vendor controls the code and the servers.</li>
				<li>Nobody on your side can judge the work.</li>
			</ul>
			<p class="answer"><b>I'll tell you</b> what you actually received,
				whether it can be maintained, whether you're being overcharged, and
				what it takes to switch vendors or bring the work in-house.</p>
		</div>

		<div class="card">
			<h3>You're facing a big technology decision</h3>
			<ul>
				<li>A vendor is proposing a &euro;200,000 implementation.</li>
				<li>Your ERP or CRM no longer fits, and the licence costs keep going up.</li>
				<li>Half the business depends on Excel files and data copied by hand
					between applications.</li>
				<li>Management has received conflicting advice: replace, rewrite,
					move to the cloud.</li>
			</ul>
			<p class="answer"><b>I'll tell you</b> whether you need to change at all,
				what you actually need, whether to buy or build, whether the costs and
				promises are realistic, and which costs and risks are hidden.</p>
		</div>

		<div class="card">
			<h3>Your systems keep breaking</h3>
			<ul>
				<li>Random outages.</li>
				<li>Backups that nobody has ever tried to restore.</li>
				<li>Deployments that everyone is afraid of.</li>
				<li>The administrator who knew how everything fits together has left.</li>
			</ul>
			<p class="answer"><b>I'll tell you</b> where the single points of failure
				are, whether you can recover from a disaster, what to fix first, and
				whether you're overpaying for infrastructure.</p>
		</div>

	</div>
</section>

<!-- how it starts ------------------------------------------------------- -->

<section>
	<h2>How it starts</h2>
	<ol class="steps">
		<li><b>A free 30-minute call.</b> You describe the problem. I tell you whether
			I can help and which package fits.</li>
		<li><b>A fixed-price proposal.</b> Scope, timeline and price, in writing.
			I'll sign an NDA if you need one.</li>
		<li><b>The assessment.</b> Findings, options with their costs, and a clear
			recommendation, presented to you and anyone you choose.</li>
	</ol>
</section>

<!-- packages ------------------------------------------------------------ -->

<section>
	<h2>Packages</h2>
	<div class="cards packages">

		<div class="card">
			<h3>Second opinion</h3>
			<div class="price">&euro;2,000</div>
			<div class="time">2&ndash;3 days, remote</div>
			<p>One question answered, such as "Is this proposal sound?", "Is this quote
				realistic?" or "Should we rewrite?".</p>
			<p class="answer">You get a written memo and a one-hour call.</p>
		</div>

		<div class="card">
			<h3>Diagnostic</h3>
			<div class="price">&euro;8,000</div>
			<div class="time">about 2 weeks, remote</div>
			<p>One system or one vendor relationship, examined in depth: code,
				architecture, data, infrastructure, and how the work is organized.</p>
			<p class="answer">You get a written report with findings, options and
				costs, and a presentation to management.</p>
		</div>

		<div class="card">
			<h3>On-site assessment</h3>
			<div class="price">from &euro;15,000</div>
			<div class="time">3&ndash;4 weeks, partly at your premises, plus travel</div>
			<p>Your whole operation: systems, data, processes, and the people who use
				them. I interview staff, watch the work being done, and map how
				information moves through the company.</p>
			<p class="answer">You get a full report, a costed roadmap, and a
				presentation to management.</p>
		</div>

	</div>
	<p class="packages-note">Next to a &euro;200,000 decision, an &euro;8,000
		diagnostic is 4% of the cost.</p>
	<p><b>Independence.</b> I take no referral fees from vendors. You own the report
		and can give it to any team or vendor. If the answer is to build something,
		I can build it, or you can hand the plan to anyone else.</p>
</section>

<!-- investors ----------------------------------------------------------- -->

<section>
	<h2>For investors and buyers</h2>
	<p>Before you fund or acquire a software company: what is the software actually
		worth, can it grow with the business, what will it cost to keep running, and
		what risks are hidden in the code and the team? The same packages, with the
		report written for the deal.</p>
</section>

<!-- stories ------------------------------------------------------------- -->

<section>
	<h2>Stories</h2>
	<div class="cards">

		<div class="card">
			<h3>Two years waiting for a simple app</h3>
			<p>A consumer-credit lender needed an app that gets a customer's employment
				history from ANAF and decides whether they qualify for a loan. A team of
				five had worked on it for two years. The difficulty wasn't technical:
				the developers never worked directly with the people who knew the
				lending rules.</p>
			<p class="answer">I started working directly with the CEO and delivered the
				app in two months. That included the ANAF integration, which required
				changes to OpenSSL so it would work with a hardware security token, and
				a rules engine that the lender's staff could configure to pre-screen
				applications.</p>
		</div>

		<div class="card placeholder">
			<h3>Story placeholder</h3>
			<p class="answer">To be written before launch.</p>
		</div>

		<div class="card placeholder">
			<h3>Story placeholder</h3>
			<p class="answer">To be written before launch.</p>
		</div>

	</div>
</section>

<!-- opinions ------------------------------------------------------------ -->

<section>
	<h2>How I see it</h2>
	<ul class="opinions">
		<li><b>Custom software fails far more often than it should, and rarely for
			technical reasons.</b> Usually the people who write the software never talk
			to the people who know the business.</li>
		<li><b>Many systems are built on whatever technology is fashionable that
			year.</b> They become legacy before launch, and you pay for that choice for
			the next ten years.</li>
		<li><b>Business software doesn't have to be slow.</b> Your staff shouldn't
			need twelve clicks to change one value, or be unable to edit a hundred
			records at once or find a record by searching.</li>
		<li><b>With AI, code is cheaper to write than ever.</b> The time saved should
			go into understanding your business, not into writing more code.</li>
	</ul>
</section>

<!-- about --------------------------------------------------------------- -->

<section>
	<h2>About me</h2>
	<div class="about">
		<img src="/cosminap.jpg" alt="Cosmin Apreutesei">
		<div>
			<p>I've written software since 2000, at every level: from network drivers
				and BIOS security software to ERP modules and web interfaces.</p>
			<p>Most developers find business database software boring. I don't. It's
				where a company's real work is done, and where bad software costs the
				most.</p>
		</div>
	</div>
	<table class="timeline">
		<tr><td>2021&ndash;now</td><td>Independent</td>
			<td>Building a framework for business database applications</td></tr>
		<tr><td>2024&ndash;2026</td><td>Dell</td>
			<td>Security software (C++, Node.js, Python)</td></tr>
		<tr><td>2019&ndash;2020</td><td>Consumer-credit lender</td>
			<td>ANAF integration and business-rules engine</td></tr>
		<tr><td>2011&ndash;2021</td><td>luapower</td>
			<td>Creator and maintainer of an open-source platform</td></tr>
		<tr><td>2010&ndash;2012</td><td>SellerEngine</td>
			<td>Amazon inventory and pricing platform; Scrum Master for a team in the
				US, UK and Romania</td></tr>
		<tr><td>2006&ndash;2009</td><td>A&amp;D Pharma</td>
			<td>ERP modules for the Sensiblu pharmacy chain, 800+ locations</td></tr>
	</table>
	<p>Based in Bucharest. I work remotely, or on-site anywhere with travel paid by
		the client. English and Romanian.</p>
</section>

<!-- closing ------------------------------------------------------------- -->

<section class="closing">
	<h2>Tell me what's going on.</h2>
	<p>The 30-minute call is free, and by the end of it you'll know whether I can
		help.</p>
	<a class="button" href="mailto:cosmin@cosminap.com?subject=Call">
		Book a free 30-minute call</a>
</section>

</div>

<footer>
	<a href="mailto:cosmin@cosminap.com">cosmin@cosminap.com</a>
	<a href="https://www.linkedin.com/in/cosmin-apreutesei">LinkedIn</a>
	<a href="https://github.com/capr">GitHub</a>
	<p>&copy; 2026 Cosmin Apreutesei</p>
</footer>

</body>
</html>
