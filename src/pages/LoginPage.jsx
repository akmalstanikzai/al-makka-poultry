import React, { useState } from 'react';
import { useDatabase } from '../context/DatabaseContext';
import { Lock, Mail, ArrowRight, ArrowLeft, ShieldCheck, Wheat, AlertCircle, Globe2, Eye, EyeOff, Bird, Phone } from 'lucide-react';
import { AboutSupport } from '../components/AboutSupport';
import { developerBrand } from '../lib/developerBrand';
import { experienceCopy } from '../lib/experienceCopy';

export const LoginPage = () => {
    const { lang, setLang, t, login, databaseError } = useDatabase();
    const copy = experienceCopy[lang] || experienceCopy.en;
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const handleSubmit = async event => {
        event.preventDefault();
        setError(null);
        if (!email || !password) {
            setError(t.invalidCredentials);
            return;
        }
        setIsSubmitting(true);
        try {
            const result = await login(email, password);
            if (!result.success) setError(result.error || t.invalidCredentials);
        } catch {
            setError(t.invalidCredentials);
        } finally {
            setIsSubmitting(false);
        }
    };
    const isRtl = lang === 'fa' || lang === 'ps';
    const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
    const PasswordIcon = showPassword ? EyeOff : Eye;

    return <main className="poultry-login" dir={isRtl ? 'rtl' : 'ltr'}>
        <section className="login-visual" aria-labelledby="login-company-name">
            <img className="login-hero-image" src="/images/poultry-feed-hero.jpg" width="1024" height="1536" alt={copy.heroAlt} fetchPriority="high"/>
            <div className="login-visual-shade"/>
            <div className="login-brand">
                <span className="login-brand-mark"><Wheat aria-hidden="true" size={28}/></span>
                <p className="login-eyebrow">{copy.eyebrow}</p>
                <h1 id="login-company-name">{copy.company}</h1>
            </div>
            <div className="login-gallery">
                <figure><img src="/images/feed-bags.jpg" width="1536" height="1024" alt={copy.feedAlt}/></figure>
                <figure><img src="/images/hen-and-chicks.jpg" width="1536" height="1024" alt={copy.poultryAlt}/></figure>
            </div>
        </section>
        <section className="login-panel" aria-labelledby="login-form-title">
            <div className="login-watermark" aria-hidden="true"><Wheat/><Bird/></div>
            <header className="login-panel-header">
                <AboutSupport className="login-support"/>
                <div className="login-languages" aria-label={copy.language}>
                    <Globe2 size={15} aria-hidden="true"/>
                    {['fa', 'ps', 'en'].map(language => <button key={language} type="button" onClick={() => setLang(language)} aria-pressed={lang === language}>{language === 'fa' ? 'دری' : language === 'ps' ? 'پښتو' : 'EN'}</button>)}
                </div>
            </header>
            <div className="login-form-wrap">
                <span className="login-security-icon"><ShieldCheck size={27} aria-hidden="true"/></span>
                <p className="login-form-eyebrow">{copy.welcome}</p>
                <h2 id="login-form-title">{t.loginTitle}</h2>
                <p className="login-hint">{copy.signInHint}</p>
                {(error || databaseError) && <div className="login-error" role="alert"><AlertCircle size={18} aria-hidden="true"/><span>{error || databaseError}</span></div>}
                <form onSubmit={handleSubmit} className="login-form" aria-busy={isSubmitting}>
                    <div className="login-field login-field-email">
                        <label htmlFor="login-email">{t.emailLabel}</label>
                        <div className="login-input-wrap"><Mail size={18} aria-hidden="true"/><input id="login-email" name="email" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" dir="ltr"/></div>
                    </div>
                    <div className="login-field login-field-password">
                        <label htmlFor="login-password">{t.passwordLabel}</label>
                        <div className="login-input-wrap"><Lock size={18} aria-hidden="true"/><input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" dir="ltr"/><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? copy.hidePassword : copy.showPassword} aria-pressed={showPassword}><PasswordIcon size={18} aria-hidden="true"/></button></div>
                    </div>
                    <button className="login-submit" type="submit" disabled={isSubmitting}><span>{isSubmitting ? copy.signingIn : t.loginBtn}</span><ArrowIcon size={18} aria-hidden="true"/></button>
                </form>
                <div className="login-secure-note"><ShieldCheck size={14} aria-hidden="true"/>{t.securityVerified}</div>
            </div>
            <footer className="login-footer">
                <a className="login-factory-phone" href={`tel:${t.companyPhoneRaw}`}><Phone size={14} aria-hidden="true"/><bdi dir="ltr">{t.companyPhone}</bdi></a>
                <div><span>{copy.developedBy}</span><a href={developerBrand.website} target="_blank" rel="noopener noreferrer" dir="ltr">{developerBrand.domain}</a></div>
            </footer>
        </section>
    </main>;
};
