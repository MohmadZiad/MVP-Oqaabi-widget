#! /bin/bash

ng build --configuration development

BUCKET_NAME="f2-platform-a0200a60-cf90-11f0-8330-0e262e70e507-dev"
BUCKET_FOLDER="/cx-channels/oqaabi-web-test"
PROFILE_NAME="Oqaab-F2"
DISTRIBUTION_ID="ESPRVP0K4364E"
BUILD_FOLDER="new-engine-widget/browser"

aws configure set s3.multipart_threshold 128MB --profile ${PROFILE_NAME}
aws s3 rm s3://${BUCKET_NAME}${BUCKET_FOLDER} --recursive --profile ${PROFILE_NAME}
aws s3 cp dist/${BUILD_FOLDER} s3://${BUCKET_NAME}${BUCKET_FOLDER} --recursive --metadata-directive REPLACE --exclude "*.js" --exclude "*.json"  --profile ${PROFILE_NAME}
aws s3 cp --content-type application/javascript dist/${BUILD_FOLDER} s3://${BUCKET_NAME}${BUCKET_FOLDER} --recursive --metadata-directive REPLACE --exclude "*" --include "*.js"  --profile ${PROFILE_NAME}
aws s3 cp --content-type application/json dist/${BUILD_FOLDER} s3://${BUCKET_NAME}${BUCKET_FOLDER} --recursive --metadata-directive REPLACE --exclude "*" --include "*.json"  --profile ${PROFILE_NAME}
aws cloudfront create-invalidation --distribution-id ${DISTRIBUTION_ID} --paths '/*' --profile ${PROFILE_NAME}
