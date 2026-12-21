const {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  GetObjectCommand
} = require('@aws-sdk/client-s3');

const { Upload } = require('@aws-sdk/lib-storage');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const endpoint = process.env.B2_ENDPOINT;
const region = new URL(endpoint).hostname.split('.')[1];

const s3 = new S3Client({
  endpoint,
  region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY
  }
});

const Bucket = process.env.B2_BUCKET_NAME;

async function uploadStream(Key, Body, ContentType) {
  const upload = new Upload({
    client: s3,
    params: { Bucket, Key, Body, ContentType },
    partSize: 16 * 1024 * 1024,
    queueSize: 4,
    leavePartsOnError: false
  });

  return upload.done();
}

async function startUpload(Key, ContentType) {
  return s3.send(new CreateMultipartUploadCommand({
    Bucket, Key, ContentType
  }));
}

async function signPart(Key, UploadId, PartNumber) {
  return getSignedUrl(s3, new UploadPartCommand({
    Bucket, Key, UploadId, PartNumber
  }), { expiresIn: 3600 });
}

async function finishUpload(Key, UploadId, Parts) {
  return s3.send(new CompleteMultipartUploadCommand({
    Bucket, Key, UploadId,
    MultipartUpload: { Parts }
  }));
}

async function cancelUpload(Key, UploadId) {
  return s3.send(new AbortMultipartUploadCommand({
    Bucket, Key, UploadId
  }));
}

async function getVideoUrl(Key) {
  return getSignedUrl(s3, new GetObjectCommand({
    Bucket, Key
  }), { expiresIn: 3600 });
}

module.exports = {
  uploadStream,
  startUpload,
  signPart,
  finishUpload,
  cancelUpload,
  getVideoUrl
};
