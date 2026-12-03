// Jenkins pipeline: lint -> test -> build image -> load into kind -> deploy with kubectl -> smoke test.
// The Jenkins agent needs: node 20 + npm, docker, kind, kubectl (see README for a ready-made Jenkins container).
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  parameters {
    booleanParam(name: 'DEPLOY_MONITORING', defaultValue: true, description: 'Also apply Prometheus, Alertmanager and Grafana')
  }

  environment {
    APP        = 'pixel-bazaar'
    KIND_CLUSTER = 'pixel-bazaar'
    NAMESPACE  = 'pixel-bazaar'
    TEST_DB    = "pg-test-${BUILD_NUMBER}"
    TEST_PORT  = '55432'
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
        sh '''
          docker rm -f $TEST_DB >/dev/null 2>&1 || true
          docker run -d --name $TEST_DB -e POSTGRES_USER=store -e POSTGRES_PASSWORD=store -e POSTGRES_DB=store_test \
            -p $TEST_PORT:5432 postgres:16-alpine
          for i in $(seq 1 30); do docker exec $TEST_DB pg_isready -U store -d store_test && break; sleep 2; done
          DATABASE_URL=postgres://store:store@localhost:$TEST_PORT/store_test npm test
        '''
      }
      post { always { sh 'docker rm -f $TEST_DB >/dev/null 2>&1 || true' } }
    }

    stage('Build image') {
      steps { sh 'docker build -t $APP:$TAG -t $APP:latest .' }
    }

    stage('Load into kind') {
      steps {
        sh '''
          kind get clusters | grep -qx $KIND_CLUSTER || kind create cluster --name $KIND_CLUSTER --config k8s/kind-config.yaml
          kind load docker-image $APP:$TAG --name $KIND_CLUSTER
        '''
      }
    }

    stage('Deploy app') {
      steps {
        sh '''
          kubectl config use-context kind-$KIND_CLUSTER
          kubectl apply -k k8s
          kubectl -n $NAMESPACE set image deployment/store store=$APP:$TAG
          kubectl -n $NAMESPACE rollout status statefulset/postgres --timeout=180s
          kubectl -n $NAMESPACE rollout status deployment/store --timeout=180s
        '''
      }
    }

    stage('Deploy monitoring') {
      when { expression { params.DEPLOY_MONITORING } }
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
    success { echo "Deployed ${APP}:${env.TAG}. Store: http://localhost:8080  Grafana: http://localhost:3030" }
    failure { sh 'kubectl -n $NAMESPACE get pods || true' }
  }
}
