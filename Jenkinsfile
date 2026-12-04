// Jenkins runs as a pod inside kind. Pipeline: lint -> test -> build image -> load into kind -> deploy with kubectl -> smoke test.
// Needs the pixel-bazaar-jenkins image (see jenkins/Dockerfile) and the Docker socket mounted from the host.
pipeline {
  agent any

  options {
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  environment {
    APP          = 'pixel-bazaar'
    KIND_CLUSTER = 'pixel-bazaar'
    NAMESPACE    = 'pixel-bazaar'
    TEST_DB      = "pg-test-${BUILD_NUMBER}"
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script { env.TAG = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim() }
        echo "Building ${APP}:${env.TAG}"
      }
    }

    stage('Install') {
      steps { sh 'npm ci' }
    }

    stage('Lint') {
      steps { sh 'npm run lint' }
    }

    stage('Test') {
      steps {
        // The test database runs on the host Docker, on the "kind" network, so the Jenkins pod can reach it by IP.
        sh '''
          docker rm -f $TEST_DB >/dev/null 2>&1 || true
          docker run -d --name $TEST_DB --network kind -e POSTGRES_USER=store -e POSTGRES_PASSWORD=store -e POSTGRES_DB=store_test postgres:16-alpine
          for i in $(seq 1 30); do docker exec $TEST_DB pg_isready -U store -d store_test && break; sleep 2; done
          DB_IP=$(docker inspect -f '{{(index .NetworkSettings.Networks "kind").IPAddress}}' $TEST_DB)
          echo "Test database at $DB_IP"
          DATABASE_URL=postgres://store:store@$DB_IP:5432/store_test npm test
        '''
      }
      post { always { sh 'docker rm -f $TEST_DB >/dev/null 2>&1 || true' } }
    }

    stage('Build image') {
      steps { sh 'docker build -t $APP:$TAG -t $APP:latest .' }
    }

    stage('Load into kind') {
      steps {
        // Docker Desktop's containerd image store breaks `kind load docker-image`,
        // so export the image to a tar and import it straight into the kind node.
        sh '''
          docker save -o /tmp/$APP-$TAG.tar $APP:$TAG
          docker exec -i $KIND_CLUSTER-control-plane ctr -n k8s.io images import --all-platforms - < /tmp/$APP-$TAG.tar
          rm -f /tmp/$APP-$TAG.tar
          docker exec $KIND_CLUSTER-control-plane crictl images | grep $APP
        '''
      }
    }

    stage('Deploy app') {
      steps {
        // kubectl uses the pod's ServiceAccount automatically, no kubeconfig needed.
        sh '''
          kubectl apply -k k8s
          kubectl -n $NAMESPACE set image deployment/store store=$APP:$TAG
          kubectl -n $NAMESPACE rollout status statefulset/postgres --timeout=180s
          kubectl -n $NAMESPACE rollout status deployment/store --timeout=180s
        '''
      }
    }

    stage('Deploy monitoring') {
      steps {
        sh '''
          kubectl apply -k monitoring
          kubectl -n monitoring rollout status deployment/prometheus --timeout=180s
          kubectl -n monitoring rollout status deployment/alertmanager --timeout=180s
          kubectl -n monitoring rollout status deployment/grafana --timeout=180s
        '''
      }
    }

    stage('Smoke test') {
      steps {
        sh '''
          kubectl -n $NAMESPACE exec deploy/store -- wget -qO- http://127.0.0.1:3000/readyz
          kubectl -n $NAMESPACE exec deploy/store -- wget -qO- http://127.0.0.1:3000/ | grep -q "Pixel Bazaar"
          kubectl -n $NAMESPACE exec deploy/store -- wget -qO- http://127.0.0.1:3000/metrics | grep -q store_http_requests_total
        '''
      }
    }
  }

  post {
    success { echo "Deployed ${APP}:${env.TAG}. Store: http://localhost:8080  Prometheus: http://localhost:9090  Alertmanager: http://localhost:9093" }
    failure { sh 'kubectl -n $NAMESPACE get pods || true' }
  }
}