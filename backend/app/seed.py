"""
Seed realistic single-campus demo data for SkillBridge.
Run from backend/: python -m app.seed
"""

from datetime import date, timedelta
from app.bootstrap import bootstrap_admin, init_db
from app.config import settings
from app.database import SessionLocal
from app.models import (
    Account,
    AccountStatusEnum,
    Conversation,
    FacultyProfile,
    Message,
    Notification,
    Post,
    PostAttachment,
    PostTypeEnum,
    ProjectRating,
    RoleEnum,
    StudentProfile,
)
from app.routers.profiles import get_or_create_category, get_or_create_skills
from app.utils.security import hash_password

# Minimal valid 1x1 PNG for pending student demo ID card preview
SAMPLE_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x10\x00\x00\x00\x10"
    b"\x08\x02\x00\x00\x00\x90\x91h6\x00\x00\x00\x1dIDATx\x9cc\x64\x60\x60"
    b"\xf8\xcf\xc0\xc0\x00\xc4\x88\x12\x03\x06\x0c\x18\x30\x60\xc0\x80\x01"
    b"\x00\x05\x98\x01\x05\xb1\xcf\xa4\xc7\x00\x00\x00\x00IEND\xaeB`\x82"
)


def seed():
    init_db()
    db = SessionLocal()
    try:
        bootstrap_admin(db)

        if db.query(Account).filter(Account.role == RoleEnum.student).count() > 0:
            print("Demo data already present. Skipping seed.")
            return

        demo_password_hash = hash_password("CampusDemo123!")

        # Pre-seed common campus skills and categories
        for cat in [
            "Web Development",
            "UI/UX & Graphic Design",
            "Data Science & ML",
            "Mobile Apps",
            "Video & Content",
            "Academic Tutoring",
        ]:
            get_or_create_category(db, cat)

        for sk in [
            "React",
            "Python",
            "FastAPI",
            "PostgreSQL",
            "Figma",
            "UI/UX Design",
            "Machine Learning",
            "Data Analysis",
            "Flutter",
            "Video Editing",
            "Technical Writing",
            "C++",
        ]:
            get_or_create_skills(db, [sk])

        students_spec = [
            {
                "email": "aarav.sharma@campus.edu",
                "full_name": "Aarav Sharma",
                "student_id": "CS2023-014",
                "department": "Computer Science & Engineering",
                "degree": "B.Tech",
                "year": "4th Year",
                "bio": "Full-stack developer building React + Python web apps and campus tools. Available for project collaborations.",
                "skills": ["React", "Python", "FastAPI", "PostgreSQL"],
                "links": [{"label": "GitHub", "url": "https://github.com/example-aarav"}],
                "status": AccountStatusEnum.approved,
            },
            {
                "email": "meera.nair@campus.edu",
                "full_name": "Meera Nair",
                "student_id": "DS2023-042",
                "department": "Design & Media",
                "degree": "B.Des",
                "year": "3rd Year",
                "bio": "Product designer specializing in Figma wireframes, branding kits, and presentation decks for student clubs.",
                "skills": ["Figma", "UI/UX Design", "Video Editing"],
                "links": [{"label": "Portfolio", "url": "https://behance.net/example-meera"}],
                "status": AccountStatusEnum.approved,
            },
            {
                "email": "rohan.verma@campus.edu",
                "full_name": "Rohan Verma",
                "student_id": "AI2024-008",
                "department": "Artificial Intelligence & Data Science",
                "degree": "B.Tech",
                "year": "3rd Year",
                "bio": "ML enthusiast working on NLP, computer vision, and Python data pipelines.",
                "skills": ["Python", "Machine Learning", "Data Analysis", "PostgreSQL"],
                "links": [{"label": "Portfolio", "url": "https://kaggle.com/example-rohan"}],
                "status": AccountStatusEnum.approved,
            },
            {
                "email": "ananya.iyer@campus.edu",
                "full_name": "Ananya Iyer",
                "student_id": "EC2024-029",
                "department": "Electronics & Communication",
                "degree": "B.Tech",
                "year": "2nd Year",
                "bio": "Cross-platform mobile developer and technical writer.",
                "skills": ["Flutter", "React", "Technical Writing"],
                "links": [],
                "status": AccountStatusEnum.approved,
            },
            {
                "email": "kabir.patel@campus.edu",
                "full_name": "Kabir Patel",
                "student_id": "CS2025-103",
                "department": "Computer Science & Engineering",
                "degree": "B.Tech",
                "year": "1st Year",
                "bio": "New student awaiting ID verification.",
                "skills": ["C++", "Python"],
                "links": [],
                "status": AccountStatusEnum.pending,
            },
        ]

        created_students: list[Account] = []
        for idx, spec in enumerate(students_spec):
            acc = Account(
                email=spec["email"],
                password_hash=demo_password_hash,
                role=RoleEnum.student,
                status=spec["status"],
            )
            db.add(acc)
            db.flush()

            id_path = None
            if spec["status"] == AccountStatusEnum.pending:
                id_dir = settings.storage_path / "id_cards"
                id_dir.mkdir(parents=True, exist_ok=True)
                rel = f"id_cards/demo_pending_{idx}.png"
                (settings.storage_path / rel).write_bytes(SAMPLE_PNG_BYTES)
                id_path = rel

            sp = StudentProfile(
                account_id=acc.id,
                full_name=spec["full_name"],
                student_id_number=spec["student_id"],
                id_card_storage_path=id_path,
                department=spec["department"],
                degree_program=spec["degree"],
                year_of_study=spec["year"],
                bio=spec["bio"],
                portfolio_links=spec["links"],
                skills=get_or_create_skills(db, spec["skills"]),
            )
            db.add(sp)
            created_students.append(acc)

        # Faculty accounts (1 approved, 1 pending)
        fac1 = Account(
            email="dr.kulkarni@campus.edu",
            password_hash=demo_password_hash,
            role=RoleEnum.faculty,
            status=AccountStatusEnum.approved,
        )
        db.add(fac1)
        db.flush()
        db.add(
            FacultyProfile(
                account_id=fac1.id,
                faculty_id_number="FAC-CSE-101",
                full_name="Dr. Sanjay Kulkarni",
                department="Computer Science & Engineering",
            )
        )

        fac2 = Account(
            email="prof.deshmukh@campus.edu",
            password_hash=demo_password_hash,
            role=RoleEnum.faculty,
            status=AccountStatusEnum.pending,
        )
        db.add(fac2)
        db.flush()
        db.add(
            FacultyProfile(
                account_id=fac2.id,
                faculty_id_number="FAC-DES-204",
                full_name="Prof. Aditi Deshmukh",
                department="Design & Media",
            )
        )

        db.flush()

        # Posts
        aarav, meera, rohan, ananya = created_students[:4]
        p1 = Post(
            author_id=aarav.id,
            post_type=PostTypeEnum.service_offer,
            title="Full-Stack React & FastAPI Web App Development",
            description="I can help student teams and clubs build responsive web portals, REST APIs, and PostgreSQL dashboards.",
            category_id=get_or_create_category(db, "Web Development").id,
            status="open",
            portfolio_links=[
                {"label": "GitHub Portfolio", "url": "https://github.com/example-aarav"},
                {"label": "Live Demo UI", "url": "https://example.com/aarav-campus-portal"},
            ],
            skills=get_or_create_skills(db, ["React", "FastAPI", "PostgreSQL"]),
        )
        p2 = Post(
            author_id=meera.id,
            post_type=PostTypeEnum.service_offer,
            title="UI/UX Wireframes & Brand Identity for Campus Projects",
            description="Offering Figma prototypes, pitch deck layouts, and clean UI systems for hackathons and final-year projects.",
            category_id=get_or_create_category(db, "UI/UX & Graphic Design").id,
            status="open",
            portfolio_links=[
                {"label": "Behance Showcase", "url": "https://behance.net/example-meera"},
            ],
            skills=get_or_create_skills(db, ["Figma", "UI/UX Design"]),
        )
        p3 = Post(
            author_id=rohan.id,
            post_type=PostTypeEnum.project_request,
            title="Need Frontend Partner for Campus Placement Analytics Portal",
            description="Looking for a React developer to build interactive charts and tables on top of our Python/FastAPI backend.",
            category_id=get_or_create_category(db, "Data Science & ML").id,
            deadline=date.today() + timedelta(days=21),
            status="open",
            portfolio_links=[
                {"label": "API Spec Repo", "url": "https://github.com/example-rohan/placement-api"},
            ],
            skills=get_or_create_skills(db, ["React", "Python", "Data Analysis"]),
        )
        p4 = Post(
            author_id=ananya.id,
            post_type=PostTypeEnum.project_request,
            title="Design & Prototype for Smart Attendance Mobile App",
            description="Completed collaboration on Flutter + Figma prototype for our department hackathon.",
            category_id=get_or_create_category(db, "Mobile Apps").id,
            status="completed",
            portfolio_links=[],
            skills=get_or_create_skills(db, ["Flutter", "Figma", "UI/UX Design"]),
        )
        db.add_all([p1, p2, p3, p4])
        db.flush()

        # Sample visual attachment for p2 (UI/UX showcase)
        post_att_dir = settings.storage_path / "post_attachments"
        post_att_dir.mkdir(parents=True, exist_ok=True)
        sample_post_img = "post_attachments/demo_ui_preview.png"
        (settings.storage_path / sample_post_img).write_bytes(SAMPLE_PNG_BYTES)
        db.add(
            PostAttachment(
                post_id=p2.id,
                original_filename="campus_ui_kit_preview.png",
                storage_path=sample_post_img,
                content_type="image/png",
                media_kind="image",
                file_size=len(SAMPLE_PNG_BYTES),
            )
        )

        # Sample conversation between Ananya & Meera (so completed project rating works)
        u1, u2 = min(ananya.id, meera.id), max(ananya.id, meera.id)
        conv = Conversation(user1_id=u1, user2_id=u2)
        db.add(conv)
        db.flush()
        db.add_all(
            [
                Message(
                    conversation_id=conv.id,
                    sender_id=ananya.id,
                    content="Hi Meera! Would you like to collaborate on the Smart Attendance App UI?",
                ),
                Message(
                    conversation_id=conv.id,
                    sender_id=meera.id,
                    content="Sure! I have shared the Figma wireframes and component kit.",
                ),
            ]
        )

        # Sample completed-project rating
        db.add(ProjectRating(post_id=p4.id, rater_id=ananya.id, ratee_id=meera.id, stars=5))
        db.add(ProjectRating(post_id=p4.id, rater_id=meera.id, ratee_id=ananya.id, stars=5))

        # Sample conversation between Faculty (Dr. Kulkarni) and Aarav
        f1, f2 = min(fac1.id, aarav.id), max(fac1.id, aarav.id)
        fconv = Conversation(user1_id=f1, user2_id=f2)
        db.add(fconv)
        db.flush()
        db.add(
            Message(
                conversation_id=fconv.id,
                sender_id=fac1.id,
                content="Hi Aarav, I am looking for a student developer to assist with our department lab portal.",
            )
        )
        db.add(
            Notification(
                account_id=aarav.id,
                type="new_message",
                title="New message from Dr. Sanjay Kulkarni",
                body="Hi Aarav, I am looking for a student developer to assist with our department lab portal.",
                link=f"/chat?conversation={fconv.id}",
            )
        )

        db.commit()
        print("SkillBridge demo data seeded successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
