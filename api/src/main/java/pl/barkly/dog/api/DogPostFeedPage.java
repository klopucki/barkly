package pl.barkly.dog.api;

import java.util.List;

public record DogPostFeedPage(List<DogPostResponse> items, int page, int size, boolean hasMore) {}
