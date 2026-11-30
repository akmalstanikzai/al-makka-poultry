import React from 'react';

// Presentation wrapper: field values, validation and submission stay with each page.
export const FormSection = ({ title, tone = 'blue', children, className = '' }) => (
  <fieldset className={`workspace-form-section ${className}`} data-tone={tone}>
    <legend>{title}</legend>
    <div className="workspace-form-section-body">{children}</div>
  </fieldset>
);
