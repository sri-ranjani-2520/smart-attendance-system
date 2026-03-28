import argparse
import shutil
import sys
from pathlib import Path


def parse_args():
    parser = argparse.ArgumentParser(
        description="Register or update a student's sample image for Smart Attendance."
    )
    parser.add_argument("--reg-no", required=True, help="Student registration number")
    parser.add_argument("--image", required=True, help="Path to the sample image file")
    parser.add_argument("--name", help="Optional student name")
    return parser.parse_args()


def copy_sample_image(project_root: Path, reg_no: str, image_path: Path):
    targets = [
        project_root / "ref_imgs" / f"{reg_no}.jpg",
        project_root / "server" / "ref_imgs" / f"{reg_no}.jpg",
    ]

    for target in targets:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(image_path, target)


def maybe_upsert_student(project_root: Path, reg_no: str, name: str | None):
    env_path = project_root / ".env"
    if not env_path.exists():
        print("No .env file found. Skipping MongoDB student upsert.")
        return

    mongo_uri = None
    for line in env_path.read_text(encoding="utf-8").splitlines():
        if line.startswith("MONGODB_URI="):
            mongo_uri = line.split("=", 1)[1].strip()
            break

    if not mongo_uri:
        print("MONGODB_URI not found in .env. Skipping MongoDB student upsert.")
        return

    try:
        from pymongo import MongoClient
    except ImportError:
        print("pymongo is not installed. Skipping MongoDB student upsert.")
        print("Install it with: python -m pip install pymongo")
        return

    client = MongoClient(mongo_uri)
    collection = client["smart_attendance"]["students"]
    update = {
        "$set": {
            "regNo": reg_no,
            "referenceImagePath": f"ref_imgs/{reg_no}.jpg",
            "active": True,
        }
    }
    if name:
        update["$set"]["name"] = name

    collection.update_one({"regNo": reg_no}, update, upsert=True)
    print(f"Student record upserted for {reg_no}.")


def main():
    args = parse_args()
    project_root = Path(__file__).resolve().parents[1]
    reg_no = args.reg_no.strip().upper()
    image_path = Path(args.image).expanduser().resolve()

    if not image_path.exists():
        print(f"Image file not found: {image_path}")
        sys.exit(1)

    copy_sample_image(project_root, reg_no, image_path)
    print(f"Sample image registered for {reg_no}.")
    maybe_upsert_student(project_root, reg_no, args.name)


if __name__ == "__main__":
    main()
