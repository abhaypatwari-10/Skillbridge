"""
Local, explainable opportunity recommendation service for SkillBridge.

Combines:
1. Skill-tag overlap (Jaccard / overlap ratio between student's skills and post's required skills)
2. TF-IDF cosine similarity between student's profile text (skills, bio, department, degree)
   and each post's text (title, description, category, skills).

Constraints from product requirements:
- No external AI APIs.
- Do NOT use ratings in recommendation ranking.
- Do NOT expose match-explanation text in the UI.
"""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.models import Post, StudentProfile


SKILL_OVERLAP_WEIGHT = 0.65
TEXT_SIMILARITY_WEIGHT = 0.35


def score_posts_for_student(student_profile: StudentProfile, posts: list[Post]) -> dict[int, float]:
    """
    Return a mapping of {post_id: score} where higher score = stronger relevance.
    """
    if not posts:
        return {}

    student_skill_names = {s.name.strip().lower() for s in student_profile.skills}
    student_text_parts = [
        " ".join(s.name for s in student_profile.skills),
        student_profile.department or "",
        student_profile.degree_program or "",
        student_profile.bio or "",
    ]
    student_doc = " ".join(part for part in student_text_parts if part).strip()

    post_docs: list[str] = []
    for post in posts:
        post_skill_str = " ".join(s.name for s in post.skills)
        cat_str = post.category.name if post.category else ""
        doc = " ".join(
            part for part in [post.title or "", post.description or "", cat_str, post_skill_str] if part
        ).strip()
        post_docs.append(doc or post.title or "")

    # Compute TF-IDF cosine similarity between student_doc and all post_docs
    tfidf_scores = [0.0] * len(posts)
    if student_doc and any(post_docs):
        try:
            vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=1)
            matrix = vectorizer.fit_transform([student_doc] + post_docs)
            sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
            tfidf_scores = [float(x) for x in sims]
        except ValueError:
            # e.g., empty vocabulary when only stop words are present
            tfidf_scores = [0.0] * len(posts)

    scores: dict[int, float] = {}
    for idx, post in enumerate(posts):
        post_skills = {s.name.strip().lower() for s in post.skills}
        if student_skill_names and post_skills:
            overlap = len(student_skill_names & post_skills)
            skill_score = overlap / max(len(post_skills), 1)
        else:
            skill_score = 0.0

        combined = (SKILL_OVERLAP_WEIGHT * skill_score) + (TEXT_SIMILARITY_WEIGHT * tfidf_scores[idx])
        scores[post.id] = round(combined, 6)

    return scores
