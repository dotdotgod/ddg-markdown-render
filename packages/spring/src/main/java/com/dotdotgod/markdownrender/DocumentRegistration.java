package com.dotdotgod.markdownrender;

import java.util.List;
import java.util.Objects;
import java.util.function.Predicate;
import jakarta.servlet.http.HttpServletRequest;

/** Explicit pure document matching, availability and immutable trusted response dependencies. */
public final class DocumentRegistration {
    final Predicate<HttpServletRequest> matches;
    final boolean hasMarkdown;
    final List<String> vary;
    /**
     * Construct trusted registration; the matcher must not authenticate or load protected data.
     * @param matches explicit public-path matcher, evaluated for GET/HEAD only
     * @param hasMarkdown available explicit Markdown view
     * @param vary trusted HTTP field names, snapshotted and validated
     */
    public DocumentRegistration(Predicate<HttpServletRequest> matches, boolean hasMarkdown, List<String> vary) {
        this.matches = Objects.requireNonNull(matches);
        this.hasMarkdown = hasMarkdown;
        this.vary = List.copyOf(vary);
        if (this.vary.stream().anyMatch(value -> !Negotiation.token(value))) throw new IllegalArgumentException("Invalid Vary field name");
    }
}
