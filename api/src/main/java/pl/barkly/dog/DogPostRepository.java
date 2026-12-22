package pl.barkly.dog;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

interface DogPostRepository extends JpaRepository<DogPostEntity, Long> {
    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner"
                    + " join fetch post.author order"
                    + " by post.publishedAt desc")
    List<DogPostEntity> findFeed();

    @Query(
            value =
                    "select post from DogPostEntity post join fetch post.dog dog join fetch"
                            + " dog.owner join fetch post.author order by post.publishedAt desc,"
                            + " post.id desc",
            countQuery = "select count(post) from DogPostEntity post")
    Page<DogPostEntity> findFeed(Pageable pageable);

    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner join"
                    + " fetch post.author where dog.id = :dogId order by post.publishedAt desc")
    List<DogPostEntity> findFeedByDogId(Long dogId);

    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner join"
                    + " fetch post.author where dog.id = :dogId order by post.publishedAt desc,"
                    + " post.id desc")
    List<DogPostEntity> findFeedByDogId(Long dogId, Pageable pageable);

    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner join"
                + " fetch post.author where post.author.id = :authorId order by post.publishedAt"
                + " desc")
    List<DogPostEntity> findFeedByAuthorId(Long authorId);

    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner join"
                    + " fetch post.author where post.author.id = :authorId order by"
                    + " post.publishedAt desc, post.id desc")
    List<DogPostEntity> findFeedByAuthorId(Long authorId, Pageable pageable);

    @Query(
            "select post from DogPostEntity post join fetch post.dog dog join fetch dog.owner where"
                    + " post.id = :id")
    Optional<DogPostEntity> findWithDogById(Long id);
}
