package pl.barkly.dog;

import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.dog.api.DogPostCommentRequest;
import pl.barkly.dog.api.DogPostCommentResponse;
import pl.barkly.dog.api.DogPostFeedPage;
import pl.barkly.dog.api.DogPostResponse;
import pl.barkly.dog.api.PostReactionPerson;
import pl.barkly.dog.api.PostReactionRequest;
import pl.barkly.dog.api.PostReactionSummary;
import pl.barkly.training.image.TrainingImageStorage;
import pl.barkly.user.UserEntity;
import pl.barkly.user.UserService;
import pl.barkly.user.access.SharedAccessService;

import java.util.Arrays;
import java.util.List;

@Service
class DogPostService {
    private final DogRepository dogs;
    private final DogPostRepository posts;
    private final UserService users;
    private final TrainingImageStorage storage;
    private final DogPostReactionRepository reactions;
    private final DogPostCommentRepository comments;
    private final SharedAccessService sharedAccess;

    DogPostService(
            DogRepository dogs,
            DogPostRepository posts,
            UserService users,
            TrainingImageStorage storage,
            DogPostReactionRepository reactions,
            DogPostCommentRepository comments,
            SharedAccessService sharedAccess) {
        this.dogs = dogs;
        this.posts = posts;
        this.users = users;
        this.storage = storage;
        this.reactions = reactions;
        this.comments = comments;
        this.sharedAccess = sharedAccess;
    }

    @Transactional(readOnly = true)
    List<DogPostResponse> feed() {
        return feed(null, false);
    }

    @Transactional(readOnly = true)
    List<DogPostResponse> feed(Long dogId, boolean mine) {
        UserEntity user = users.currentUser();
        var candidates =
                dogId != null
                        ? posts.findFeedByDogId(dogId)
                        : mine ? posts.findFeedByAuthorId(user.getId()) : posts.findFeed();
        return candidates.stream()
                .filter(post -> canView(post.getDog(), user))
                .filter(post -> !mine || post.getAuthor().getId().equals(user.getId()))
                .map(this::response)
                .toList();
    }

    @Transactional(readOnly = true)
    DogPostFeedPage feedPage(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.clamp(size, 1, 50);
        UserEntity user = users.currentUser();
        var candidates = posts.findFeed(PageRequest.of(safePage, safeSize));
        List<DogPostEntity> visible =
                candidates.getContent().stream()
                        .filter(post -> canView(post.getDog(), user))
                        .toList();
        return new DogPostFeedPage(
                visible.stream().limit(safeSize).map(this::response).toList(),
                safePage,
                safeSize,
                candidates.hasNext());
    }

    @Transactional
    DogPostResponse create(Long dogId, String content, MultipartFile image) {
        DogEntity dog =
                dogs.findById(dogId)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Dog not found"));
        UserEntity user = users.currentUser();
        if (!sharedAccess.canManageDog(dog, user))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot post for this dog");
        String text = content == null ? "" : content.trim();
        if (text.isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Post content is required");
        String imageKey = image == null || image.isEmpty() ? null : storage.store(image);
        try {
            return response(posts.save(new DogPostEntity(dog, user, text, imageKey)));
        } catch (RuntimeException exception) {
            if (imageKey != null) storage.delete(imageKey);
            throw exception;
        }
    }

    @Transactional
    void delete(Long id) {
        DogPostEntity post =
                posts.findWithDogById(id)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Post not found"));
        if (!post.getAuthor().getId().equals(users.currentUser().getId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot delete this post");
        String key = post.getImageKey();
        posts.delete(post);
        if (key != null) {
            org.springframework.transaction.support.TransactionSynchronizationManager
                    .registerSynchronization(
                            new org.springframework.transaction.support
                                    .TransactionSynchronization() {
                                @Override
                                public void afterCommit() {
                                    storage.delete(key);
                                }
                            });
        }
    }

    @Transactional(readOnly = true)
    Resource loadImage(Long id) {
        return storage.load(imagePost(id).getImageKey());
    }

    @Transactional(readOnly = true)
    MediaType imageContentType(Long id) {
        String key = imagePost(id).getImageKey();
        if (key.endsWith(".png")) return MediaType.IMAGE_PNG;
        if (key.endsWith(".webp")) return MediaType.parseMediaType("image/webp");
        return MediaType.IMAGE_JPEG;
    }

    @Transactional
    DogPostResponse react(Long id, PostReactionRequest request) {
        DogPostEntity post = visiblePost(id);
        UserEntity user = users.currentUser();
        reactions
                .findByPost_IdAndUser_Id(id, user.getId())
                .ifPresentOrElse(
                        existing -> {
                            if (existing.getReactionType() == request.reactionType())
                                reactions.delete(existing);
                            else existing.setReactionType(request.reactionType());
                        },
                        () ->
                                reactions.save(
                                        new DogPostReactionEntity(
                                                post, user, request.reactionType())));
        return response(post);
    }

    @Transactional(readOnly = true)
    List<PostReactionPerson> reactionPeople(Long id) {
        visiblePost(id);
        return reactions.findAllByPost_Id(id).stream()
                .map(
                        reaction ->
                                new PostReactionPerson(
                                        reaction.getUser().getDisplayName(),
                                        reaction.getReactionType()))
                .toList();
    }

    @Transactional(readOnly = true)
    List<DogPostCommentResponse> comments(Long id) {
        visiblePost(id);
        UserEntity user = users.optionalCurrentUser().orElse(null);
        return comments.findAllByPost_IdOrderByPublishedAtAsc(id).stream()
                .map(comment -> commentResponse(comment, user))
                .toList();
    }

    @Transactional
    DogPostCommentResponse addComment(Long id, DogPostCommentRequest request) {
        DogPostEntity post = visiblePost(id);
        String content = request.content().trim();
        DogPostCommentEntity comment =
                comments.save(new DogPostCommentEntity(post, users.currentUser(), content));
        return commentResponse(comment, users.currentUser());
    }

    @Transactional
    void deleteComment(Long id) {
        DogPostCommentEntity comment =
                comments.findById(id)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Comment not found"));
        if (!comment.getUser().getId().equals(users.currentUser().getId()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You cannot delete this comment");
        comments.delete(comment);
    }

    private DogPostEntity visiblePost(Long id) {
        DogPostEntity post =
                posts.findWithDogById(id)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Post not found"));
        if (!canView(post.getDog(), users.currentUser()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found");
        return post;
    }

    private DogPostEntity imagePost(Long id) {
        DogPostEntity post = visiblePost(id);
        if (post.getImageKey() == null)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Post image not found");
        return post;
    }

    private boolean canView(DogEntity dog, UserEntity user) {
        return (user != null && sharedAccess.canManageDog(dog, user))
                || dog.getVisibility() == DogVisibility.PUBLIC
                || (dog.getVisibility() == DogVisibility.MEMBERS && user != null);
    }

    private DogPostResponse response(DogPostEntity post) {
        UserEntity user = users.optionalCurrentUser().orElse(null);
        List<DogPostReactionEntity> allReactions = reactions.findAllByPost_Id(post.getId());
        List<PostReactionSummary> summaries =
                Arrays.stream(PostReactionType.values())
                        .map(
                                type ->
                                        new PostReactionSummary(
                                                type,
                                                allReactions.stream()
                                                        .filter(
                                                                reaction ->
                                                                        reaction.getReactionType()
                                                                                == type)
                                                        .count()))
                        .filter(summary -> summary.count() > 0)
                        .toList();
        PostReactionType myReaction =
                user == null
                        ? null
                        : allReactions.stream()
                                .filter(reaction -> reaction.getUser().getId().equals(user.getId()))
                                .map(DogPostReactionEntity::getReactionType)
                                .findFirst()
                                .orElse(null);
        return new DogPostResponse(
                post.getId(),
                post.getDog().getId(),
                post.getDog().getName(),
                post.getAuthor().getDisplayName(),
                post.getContent(),
                post.getImageKey() != null,
                post.getPublishedAt(),
                summaries,
                myReaction,
                comments.countByPost_Id(post.getId()),
                post.getAuthor().getId().equals(user.getId()));
    }

    private DogPostCommentResponse commentResponse(DogPostCommentEntity comment, UserEntity user) {
        return new DogPostCommentResponse(
                comment.getId(),
                comment.getUser().getDisplayName(),
                comment.getContent(),
                comment.getPublishedAt(),
                user != null && comment.getUser().getId().equals(user.getId()));
    }
}
