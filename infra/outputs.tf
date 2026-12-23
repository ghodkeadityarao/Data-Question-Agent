output "url" {
  value = aws_lambda_function_url.app.function_url
}

output "repository" {
  value = aws_ecr_repository.app.repository_url
}

output "deploy_role_arn" {
  value = aws_iam_role.deploy.arn
}
