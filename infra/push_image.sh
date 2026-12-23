#!/bin/sh
# Build the Lambda image and push it as :latest. Usage: sh infra/push_image.sh <repository url from terraform output>
set -eu
REPO=${1:?"give the repository url"}
REGION=$(echo "$REPO" | cut -d. -f4)
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "${REPO%%/*}"
# Lambda needs an x86 image without the extra provenance manifest, also when built on an Apple chip.
docker build --platform linux/amd64 --provenance=false -f Dockerfile.lambda -t "$REPO:latest" .
docker push "$REPO:latest"
