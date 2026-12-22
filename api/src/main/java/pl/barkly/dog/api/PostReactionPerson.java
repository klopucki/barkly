package pl.barkly.dog.api;

import pl.barkly.dog.PostReactionType;

public record PostReactionPerson(String displayName, PostReactionType reactionType) {}
