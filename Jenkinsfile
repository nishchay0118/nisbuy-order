pipeline {
    agent any

    environment {
        DOCKER_IMAGE = 'nishchay0118/nisbuy-order'
        GITOPS_REPO = 'https://github.com/nishchay0118/nisbuy-gitops.git'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    env.IMAGE_TAG = env.GIT_COMMIT.take(7)
                    echo "Building image: ${DOCKER_IMAGE}:${IMAGE_TAG}"
                }
            }
        }

        stage('Validate') {
            steps {
                sh '''
                    echo "Validating Order project files..."
                    test -f package.json
                    test -f package-lock.json
                    test -f Dockerfile
                    test -f app.js
                    node --check app.js
                    echo "Order project validation successful"
                    echo "No automated test suite configured; npm test is not run"
                '''
            }
        }

        stage('Build Docker Image') {
            steps {
                sh 'docker build -t ${DOCKER_IMAGE}:${IMAGE_TAG} .'
            }
        }

        stage('Push Docker Image') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-creds',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh '''
                        echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin
                        docker push ${DOCKER_IMAGE}:${IMAGE_TAG}
                        docker logout
                    '''
                }
            }
        }

        stage('Update GitOps Repository') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'github-gitops-creds',
                    usernameVariable: 'GIT_USER',
                    passwordVariable: 'GIT_TOKEN'
                )]) {
                    sh '''
                        set -e

                        export GIT_ASKPASS="$(mktemp)"
                        cat > "$GIT_ASKPASS" <<'SCRIPT'
#!/bin/sh
case "$1" in
    *Username*) echo "$GIT_USER" ;;
    *Password*) echo "$GIT_TOKEN" ;;
esac
SCRIPT
                        chmod +x "$GIT_ASKPASS"
                        export GIT_TERMINAL_PROMPT=0

                        git clone "$GITOPS_REPO" gitops
                        cd gitops

                        sed -i "s/newTag: .*/newTag: ${IMAGE_TAG}/" apps/order/kustomization.yaml

                        git config user.name "Jenkins"
                        git config user.email "jenkins@localhost"

                        git add apps/order/kustomization.yaml
                        git commit -m "Update order image to ${IMAGE_TAG}"
                        git push origin main

                        rm -f "$GIT_ASKPASS"
                    '''
                }
            }
        }
    }

    post {
        success {
            echo 'Order CI pipeline completed successfully!'
        }
        failure {
            echo 'Order CI pipeline failed. Check the stage logs.'
        }
    }
}
