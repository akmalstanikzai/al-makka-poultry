import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, ExternalLink, Globe2, Headset, MessageCircle, Phone, Wheat, X } from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { developerBrand } from '../lib/developerBrand';
import { experienceCopy } from '../lib/experienceCopy';

export const AboutSupport = ({ compact = false, className = '' }) => {
    const { lang, t } = useDatabase();
    const copy = experienceCopy[lang] || experienceCopy.en;
    const [open, setOpen] = useState(false);
    const dialogRef = useRef(null);
    const titleId = useId();

    useEffect(() => {
        if (!open) return;
        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const dialog = dialogRef.current;
        dialog?.querySelector('button')?.focus();
        const handleKey = event => {
            if (event.key === 'Escape') {
                // Keep the mobile navigation drawer open beneath this dialog.
                event.stopPropagation();
                setOpen(false);
            }
            if (event.key !== 'Tab') return;
            const controls = [...dialog.querySelectorAll('a[href], button:not(:disabled)')];
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
            }
        };
        dialog?.addEventListener('keydown', handleKey);
        return () => {
            document.body.style.overflow = previousOverflow;
            dialog?.removeEventListener('keydown', handleKey);
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
        };
    }, [open]);

    return <>
        <button type="button" className={`support-trigger ${className}`} onClick={() => setOpen(true)} title={copy.about} aria-label={copy.about} aria-haspopup="dialog">
            <Headset aria-hidden="true" size={18}/>
            {!compact && <span>{copy.about}</span>}
        </button>
        {open && createPortal(<div className="support-overlay" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
            <section ref={dialogRef} className="support-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} dir={lang === 'en' ? 'ltr' : 'rtl'}>
                <header className="support-dialog-heading">
                    <div><Headset aria-hidden="true" size={22}/><h2 id={titleId}>{copy.about}</h2></div>
                    <button type="button" onClick={() => setOpen(false)} aria-label={t.cancel}><X size={20}/></button>
                </header>
                <div className="support-dialog-body">
                    <section className="support-company">
                        <Wheat size={32} aria-hidden="true"/>
                        <div><h3>{copy.company}</h3><span><Building2 size={13} aria-hidden="true"/>{copy.companyContact}</span></div>
                        <a className="support-contact" href={`tel:${t.companyPhoneRaw}`}><Phone size={17} aria-hidden="true"/><bdi dir="ltr">{t.companyPhone}</bdi></a>
                    </section>
                    <section className="support-developer">
                        <span className="support-kicker">{copy.support}</span>
                        <h3>{developerBrand.name}</h3>
                        <p>{copy.supportHint}</p>
                        <a className="support-link" href={developerBrand.website} target="_blank" rel="noopener noreferrer"><Globe2 aria-hidden="true" size={20}/><span><small>{copy.website}</small><bdi dir="ltr">{developerBrand.domain}</bdi></span><ExternalLink size={15} aria-hidden="true"/></a>
                        <a className="support-link support-whatsapp" href={developerBrand.whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" size={20}/><span><small>{copy.whatsapp}</small><bdi dir="ltr">{developerBrand.whatsapp}</bdi></span><ExternalLink size={15} aria-hidden="true"/></a>
                    </section>
                </div>
            </section>
        </div>, document.body)}
    </>;
};
