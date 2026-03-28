import argparse
import shutil
import sys
from pathlib import Path


VALID_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def parse_args():
    parser = argparse.ArgumentParser(
        description="Import student sample images from an external folder into Smart Attendance."
    )
    parser.add_argument(
        "--source-dir",
        required=True,
        help="Folder containing student images. Filenames should be registration numbers.",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Overwrite existing sample images if they already exist.",
    )
    return parser.parse_args()


def copy_to_targets(project_root: Path, reg_no: str, image_path: Path, overwrite: bool):
    targets = [
        project_root / "ref_imgs" / f"{reg_no}.jpg",
        project_root / "server" / "ref_imgs" / f"{reg_no}.jpg",
    ]

    copied_paths = []
    for target in targets:
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and not overwrite:
            continue
        shutil.copy2(image_path, target)
        copied_paths.append(target)

    return copied_paths


def main():
    args = parse_args()
    project_root = Path(__file__).resolve().parents[1]
    source_dir = Path(args.source_dir).expanduser().resolve()

    if not source_dir.exists() or not source_dir.is_dir():
        print(f"Source directory not found: {source_dir}")
        sys.exit(1)

    image_files = [path for path in source_dir.iterdir() if path.suffix.lower() in VALID_EXTENSIONS]
    if not image_files:
        print("No valid image files found in the source directory.")
        sys.exit(1)

    imported_count = 0
    skipped_count = 0

    for image_path in sorted(image_files):
        reg_no = image_path.stem.strip().upper()
        copied_paths = copy_to_targets(project_root, reg_no, image_path, args.overwrite)

        if copied_paths:
            imported_count += 1
            print(f"Imported {image_path.name} as {reg_no}.jpg")
        else:
            skipped_count += 1
            print(f"Skipped {image_path.name} because the target already exists.")

    print(f"Completed. Imported: {imported_count}, Skipped: {skipped_count}")


if __name__ == "__main__":
    main()
