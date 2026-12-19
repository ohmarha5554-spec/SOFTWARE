import React from 'react';

export default function HeroBanner({ serviceCode, title, subtitle, iconSrc }) {
  return (
    <section className="hero-banner">
      <div className="hero-text">
        <p className="hero-eyebrow">{serviceCode}</p>
        <h1 className="hero-title">{title}</h1>
        <p className="hero-subtitle">{subtitle}</p>
      </div>
      <img className="hero-motif" src="/assets/service-motif.svg" alt="" width={240} height={156} />
      <img className="hero-icon-center" src={iconSrc} alt="" width={24} height={24} />
    </section>
  );
}
